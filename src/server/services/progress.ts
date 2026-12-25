/**
 * Member work: enroll in a project, open a task, submit, admin review.
 */
import { and, asc, count, desc, eq, gt, inArray, lt } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { audit } from "@/server/audit";
import { AppError, badState, notFound } from "@/server/errors";
import { loadAccessContext } from "./access";
import { badgesFor, levelFor, streakFor, xpFor } from "@/server/domain/gamification";
import type { ProgressStatus } from "@/server/db/schema";

export async function enroll(userId: string, projectId: string) {
  const project = await db.query.projects.findFirst({
    where: and(eq(schema.projects.id, projectId), eq(schema.projects.isActive, true)),
  });
  if (!project) throw notFound("Project");
  await db.insert(schema.enrollments).values({ userId, projectId }).onConflictDoNothing();
}

/** Everything the task page needs, with access already decided. */
export async function getTaskForMember(userId: string, taskId: string) {
  const task = await db.query.tasks.findFirst({
    where: and(eq(schema.tasks.id, taskId), eq(schema.tasks.isPublished, true)),
    with: { project: { with: { platform: true } } },
  });
  if (!task || !task.project.isActive || !task.project.platform.isActive) throw notFound("Task");

  const [access, progress, prev, next] = await Promise.all([
    loadAccessContext(userId),
    db.query.taskProgress.findFirst({
      where: and(eq(schema.taskProgress.userId, userId), eq(schema.taskProgress.taskId, taskId)),
    }),
    db.query.tasks.findFirst({
      columns: { id: true, title: true },
      where: and(eq(schema.tasks.projectId, task.projectId), eq(schema.tasks.isPublished, true), lt(schema.tasks.position, task.position)),
      orderBy: desc(schema.tasks.position),
    }),
    db.query.tasks.findFirst({
      columns: { id: true, title: true },
      where: and(eq(schema.tasks.projectId, task.projectId), eq(schema.tasks.isPublished, true), gt(schema.tasks.position, task.position)),
      orderBy: asc(schema.tasks.position),
    }),
  ]);

  const decision = access.check(task);
  return {
    task: decision.allowed ? task : { ...task, content: "", submissionHint: null }, // never leak locked content
    access: decision,
    progress: progress ?? null,
    prev: prev ?? null,
    next: next ?? null,
  };
}

async function assertCanWork(userId: string, taskId: string) {
  const { access, task } = await getTaskForMember(userId, taskId);
  if (!access.allowed) {
    throw new AppError("PAYMENT_REQUIRED", "This task is locked. Subscribe or ask the admin to unlock it.");
  }
  await enroll(userId, task.projectId); // opening a task implies the project
  return task;
}

export async function startTask(userId: string, taskId: string) {
  await assertCanWork(userId, taskId);
  await db.insert(schema.taskProgress).values({ userId, taskId }).onConflictDoNothing();
}

const SUBMITTABLE: ProgressStatus[] = ["IN_PROGRESS", "CHANGES_REQUESTED"];

export async function submitTask(userId: string, taskId: string, submission: string) {
  await assertCanWork(userId, taskId);
  const existing = await db.query.taskProgress.findFirst({
    where: and(eq(schema.taskProgress.userId, userId), eq(schema.taskProgress.taskId, taskId)),
  });
  if (existing && !SUBMITTABLE.includes(existing.status)) {
    throw badState(existing.status === "COMPLETED" ? "This task is already completed." : "Already submitted — wait for review.");
  }
  const values = { status: "SUBMITTED" as const, submission, submittedAt: new Date() };
  // The status check above can race an admin review or a second submit, so the update itself only
  // applies while the row is still submittable; otherwise nothing is written and we report why.
  const written = await db
    .insert(schema.taskProgress)
    .values({ userId, taskId, ...values })
    .onConflictDoUpdate({
      target: [schema.taskProgress.userId, schema.taskProgress.taskId],
      set: values,
      setWhere: inArray(schema.taskProgress.status, SUBMITTABLE),
    })
    .returning({ id: schema.taskProgress.id });
  if (written.length === 0) {
    const now = await db.query.taskProgress.findFirst({
      columns: { status: true },
      where: and(eq(schema.taskProgress.userId, userId), eq(schema.taskProgress.taskId, taskId)),
    });
    throw badState(now?.status === "COMPLETED" ? "This task is already completed." : "Already submitted — wait for review.");
  }
}

// =========================================================== admin

export async function listSubmissions(status: ProgressStatus = "SUBMITTED") {
  return db
    .select({
      id: schema.taskProgress.id,
      status: schema.taskProgress.status,
      submittedAt: schema.taskProgress.submittedAt,
      updatedAt: schema.taskProgress.updatedAt,
      memberId: schema.users.id,
      memberName: schema.users.fullName,
      memberAlias: schema.users.alias,
      taskTitle: schema.tasks.title,
      taskPosition: schema.tasks.position,
      projectName: schema.projects.name,
      platformName: schema.platforms.name,
    })
    .from(schema.taskProgress)
    .innerJoin(schema.users, eq(schema.users.id, schema.taskProgress.userId))
    .innerJoin(schema.tasks, eq(schema.tasks.id, schema.taskProgress.taskId))
    .innerJoin(schema.projects, eq(schema.projects.id, schema.tasks.projectId))
    .innerJoin(schema.platforms, eq(schema.platforms.id, schema.projects.platformId))
    .where(eq(schema.taskProgress.status, status))
    .orderBy(status === "SUBMITTED" ? asc(schema.taskProgress.submittedAt) : desc(schema.taskProgress.updatedAt))
    .limit(200);
}

export async function getSubmission(progressId: string) {
  const row = await db.query.taskProgress.findFirst({
    where: eq(schema.taskProgress.id, progressId),
    with: { user: true, task: { with: { project: { with: { platform: true } } } } },
  });
  if (!row) throw notFound("Submission");
  return row;
}

export async function reviewSubmission(
  adminId: string,
  input: { progressId: string; decision: "COMPLETED" | "CHANGES_REQUESTED"; feedback?: string },
) {
  const [row] = await db
    .update(schema.taskProgress)
    .set({ status: input.decision, feedback: input.feedback ?? null, reviewerId: adminId, reviewedAt: new Date() })
    .where(and(eq(schema.taskProgress.id, input.progressId), eq(schema.taskProgress.status, "SUBMITTED")))
    .returning();
  if (!row) throw badState("This submission was already reviewed or changed.");
  await audit({
    actorId: adminId,
    action: "submission.reviewed",
    targetType: "task_progress",
    targetId: row.id,
    meta: { decision: input.decision },
  });
}

/**
 * A member's work across all projects (member dashboard + admin member page).
 * Tasks a member can't open any more (unpublished, hidden project/platform) are left
 * out unless `includeHidden`, so the dashboard never links to a 404.
 */
export async function listMemberProgress(userId: string, { includeHidden = false } = {}) {
  return db
    .select({
      progressId: schema.taskProgress.id,
      status: schema.taskProgress.status,
      updatedAt: schema.taskProgress.updatedAt,
      feedback: schema.taskProgress.feedback,
      taskId: schema.tasks.id,
      taskTitle: schema.tasks.title,
      taskPosition: schema.tasks.position,
      projectId: schema.projects.id,
      projectName: schema.projects.name,
      platformName: schema.platforms.name,
    })
    .from(schema.taskProgress)
    .innerJoin(schema.tasks, eq(schema.tasks.id, schema.taskProgress.taskId))
    .innerJoin(schema.projects, eq(schema.projects.id, schema.tasks.projectId))
    .innerJoin(schema.platforms, eq(schema.platforms.id, schema.projects.platformId))
    .where(
      and(
        eq(schema.taskProgress.userId, userId),
        includeHidden ? undefined : and(eq(schema.tasks.isPublished, true), eq(schema.projects.isActive, true), eq(schema.platforms.isActive, true)),
      ),
    )
    .orderBy(desc(schema.taskProgress.updatedAt));
}

export async function listMemberEnrollments(userId: string) {
  return db
    .select({
      projectId: schema.projects.id,
      projectName: schema.projects.name,
      platformName: schema.platforms.name,
      platformSlug: schema.platforms.slug,
      enrolledAt: schema.enrollments.createdAt,
    })
    .from(schema.enrollments)
    .innerJoin(schema.projects, eq(schema.projects.id, schema.enrollments.projectId))
    .innerJoin(schema.platforms, eq(schema.platforms.id, schema.projects.platformId))
    .where(eq(schema.enrollments.userId, userId))
    .orderBy(desc(schema.enrollments.createdAt));
}

/**
 * Dashboard view of each joined project: status, done/total and the task to
 * do next (first published task, in order, that isn't completed).
 */
export async function memberProjectOverview(userId: string) {
  const joined = await listMemberEnrollments(userId);
  if (joined.length === 0) return [];
  const projectIds = joined.map((e) => e.projectId);
  const [projects, tasks, progress] = await Promise.all([
    db.query.projects.findMany({ where: inArray(schema.projects.id, projectIds), columns: { id: true, status: true } }),
    db.query.tasks.findMany({
      where: and(inArray(schema.tasks.projectId, projectIds), eq(schema.tasks.isPublished, true)),
      columns: { id: true, projectId: true, position: true, title: true, chapter: true },
      orderBy: asc(schema.tasks.position),
    }),
    db
      .select({ taskId: schema.taskProgress.taskId, status: schema.taskProgress.status })
      .from(schema.taskProgress)
      .innerJoin(schema.tasks, eq(schema.tasks.id, schema.taskProgress.taskId))
      .where(and(eq(schema.taskProgress.userId, userId), inArray(schema.tasks.projectId, projectIds))),
  ]);
  const statusOf = new Map(progress.map((p) => [p.taskId, p.status]));
  const projectStatus = new Map(projects.map((p) => [p.id, p.status]));

  return joined.map((e) => {
    const own = tasks.filter((t) => t.projectId === e.projectId);
    const next = own.find((t) => statusOf.get(t.id) !== "COMPLETED") ?? null;
    return {
      ...e,
      status: projectStatus.get(e.projectId) ?? "LIVE",
      total: own.length,
      done: own.filter((t) => statusOf.get(t.id) === "COMPLETED").length,
      next: next && { ...next, progress: statusOf.get(next.id) ?? null },
    };
  });
}

/** XP, level, streak and badges for the dashboard's player card. */
export async function memberGameStats(userId: string) {
  const rows = await db
    .select({
      status: schema.taskProgress.status,
      createdAt: schema.taskProgress.createdAt,
      submittedAt: schema.taskProgress.submittedAt,
      reviewedAt: schema.taskProgress.reviewedAt,
      projectId: schema.tasks.projectId,
      chapter: schema.tasks.chapter,
    })
    .from(schema.taskProgress)
    .innerJoin(schema.tasks, eq(schema.tasks.id, schema.taskProgress.taskId))
    .where(eq(schema.taskProgress.userId, userId));

  const projectIds = [...new Set(rows.map((r) => r.projectId))];
  const [chapterRows, joined] = await Promise.all([
    projectIds.length
      ? db
          .select({ projectId: schema.tasks.projectId, chapter: schema.tasks.chapter, n: count() })
          .from(schema.tasks)
          .where(and(inArray(schema.tasks.projectId, projectIds), eq(schema.tasks.isPublished, true)))
          .groupBy(schema.tasks.projectId, schema.tasks.chapter)
      : Promise.resolve([]),
    db.select({ n: count() }).from(schema.enrollments).where(eq(schema.enrollments.userId, userId)),
  ]);
  const chapterTotals = new Map(chapterRows.filter((c) => c.chapter).map((c) => [`${c.projectId}::${c.chapter}`, c.n]));

  const xp = xpFor(rows);
  const streak = streakFor(rows);
  return {
    xp,
    ...levelFor(xp),
    streak,
    badges: badgesFor(rows, chapterTotals, joined[0]?.n ?? 0, streak.best),
  };
}
