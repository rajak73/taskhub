/**
 * Catalog: Platform → Project → Task.
 * Member reads only see active/published items. Admin writes are audited.
 */
import { and, asc, count, desc, eq, ilike, isNull, max, or, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/server/db";
import { slugify } from "@/lib/ids";
import { audit } from "@/server/audit";
import { AppError, notFound } from "@/server/errors";
import { parseGuideByHeadings, planGuideSync, type ParsedTask } from "@/server/domain/guide";
import { parseGuideWithClaude } from "@/server/ai/claude-guide";
import type { ProjectStatus } from "@/server/db/schema";
import { isUniqueViolation } from "./accounts";
import { loadAccessContext, loadProgressMap } from "./access";

// =========================================================== member reads

/** Active platforms with project counts. `q` searches platform and project names. */
export async function listActivePlatforms(q?: string) {
  const term = q?.trim();
  const search = term
    ? or(
        ilike(schema.platforms.name, `%${term}%`),
        ilike(schema.platforms.description, `%${term}%`),
        sql`exists (select 1 from ${schema.projects} p where p.platform_id = ${schema.platforms.id} and p.is_active and p.name ilike ${`%${term}%`})`,
      )
    : undefined;
  return db
    .select({
      id: schema.platforms.id,
      slug: schema.platforms.slug,
      name: schema.platforms.name,
      description: schema.platforms.description,
      websiteUrl: schema.platforms.websiteUrl,
      projectCount: sql<number>`count(${schema.projects.id})::int`,
      liveCount: sql<number>`count(${schema.projects.id}) filter (where ${schema.projects.status} = 'LIVE')::int`,
      upcomingCount: sql<number>`count(${schema.projects.id}) filter (where ${schema.projects.status} = 'UPCOMING')::int`,
    })
    .from(schema.platforms)
    .leftJoin(schema.projects, and(eq(schema.projects.platformId, schema.platforms.id), eq(schema.projects.isActive, true)))
    .where(and(eq(schema.platforms.isActive, true), search))
    .groupBy(schema.platforms.id)
    .orderBy(asc(schema.platforms.sortOrder), asc(schema.platforms.name));
}

/** Live and upcoming projects across all platforms, for the dashboard. */
export async function listOpenProjects() {
  return db
    .select({
      id: schema.projects.id,
      name: schema.projects.name,
      status: schema.projects.status,
      platformName: schema.platforms.name,
      platformSlug: schema.platforms.slug,
    })
    .from(schema.projects)
    .innerJoin(schema.platforms, eq(schema.platforms.id, schema.projects.platformId))
    .where(
      and(
        eq(schema.projects.isActive, true),
        eq(schema.platforms.isActive, true),
        or(eq(schema.projects.status, "LIVE"), eq(schema.projects.status, "UPCOMING")),
      ),
    )
    .orderBy(asc(schema.projects.status), asc(schema.platforms.name), asc(schema.projects.name))
    .limit(30);
}

/** Published task counts per active project (one query, keyed by project id). */
async function publishedTaskCounts() {
  const rows = await db
    .select({ projectId: schema.tasks.projectId, n: count() })
    .from(schema.tasks)
    .where(eq(schema.tasks.isPublished, true))
    .groupBy(schema.tasks.projectId);
  return new Map(rows.map((r) => [r.projectId, r.n]));
}

/**
 * Everything the public home page shows: platforms → projects (status, task
 * count, chapter names). Task guides themselves are never included.
 */
export async function listPublicCatalog() {
  const [platforms, taskCounts, chapters] = await Promise.all([
    db.query.platforms.findMany({
      where: eq(schema.platforms.isActive, true),
      orderBy: [asc(schema.platforms.sortOrder), asc(schema.platforms.name)],
      with: {
        projects: {
          where: eq(schema.projects.isActive, true),
          orderBy: [asc(schema.projects.sortOrder), asc(schema.projects.name)],
          columns: { id: true, name: true, description: true, status: true, pricePerTaskPaise: true },
        },
      },
    }),
    publishedTaskCounts(),
    db
      .selectDistinct({ projectId: schema.tasks.projectId, chapter: schema.tasks.chapter })
      .from(schema.tasks)
      .where(and(eq(schema.tasks.isPublished, true), sql`${schema.tasks.chapter} is not null`)),
  ]);
  const chaptersBy = new Map<string, string[]>();
  for (const c of chapters) chaptersBy.set(c.projectId, [...(chaptersBy.get(c.projectId) ?? []), c.chapter!]);
  return platforms.map((p) => ({
    ...p,
    projects: p.projects.map((pr) => ({ ...pr, taskCount: taskCounts.get(pr.id) ?? 0, chapterCount: chaptersBy.get(pr.id)?.length ?? 0 })),
  }));
}

export async function getActivePlatformWithProjects(slug: string, userId: string) {
  const platform = await db.query.platforms.findFirst({
    where: and(eq(schema.platforms.slug, slug), eq(schema.platforms.isActive, true)),
    with: {
      projects: {
        where: eq(schema.projects.isActive, true),
        orderBy: [asc(schema.projects.sortOrder), asc(schema.projects.name)],
      },
    },
  });
  if (!platform) throw notFound("Platform");

  const enrolled = await db
    .select({ projectId: schema.enrollments.projectId })
    .from(schema.enrollments)
    .where(eq(schema.enrollments.userId, userId));
  const enrolledIds = new Set(enrolled.map((e) => e.projectId));
  const taskCounts = await publishedTaskCounts();

  return {
    ...platform,
    projects: platform.projects.map((p) => ({ ...p, enrolled: enrolledIds.has(p.id), taskCount: taskCounts.get(p.id) ?? 0 })),
  };
}

/** Project page for a member: tasks with lock state and the member's progress. */
export async function getProjectForMember(projectId: string, userId: string) {
  const project = await db.query.projects.findFirst({
    where: and(eq(schema.projects.id, projectId), eq(schema.projects.isActive, true)),
    with: {
      platform: true,
      tasks: { where: eq(schema.tasks.isPublished, true), orderBy: asc(schema.tasks.position) },
    },
  });
  if (!project || !project.platform.isActive) throw notFound("Project");

  const [access, progress, enrollment] = await Promise.all([
    loadAccessContext(userId),
    loadProgressMap(userId, project.tasks.map((t) => t.id)),
    db.query.enrollments.findFirst({
      where: and(eq(schema.enrollments.userId, userId), eq(schema.enrollments.projectId, projectId)),
    }),
  ]);

  return {
    project,
    enrolled: Boolean(enrollment),
    hasPaidAccess: access.hasPaidAccess,
    paymentsEnabled: access.paymentsEnabled,
    tasks: project.tasks.map((t) => ({
      id: t.id,
      position: t.position,
      chapter: t.chapter,
      title: t.title,
      summary: t.summary,
      access: access.check(t),
      progress: progress.get(t.id)?.status ?? null,
    })),
  };
}

// =========================================================== admin reads

export async function adminListPlatforms() {
  return db
    .select({
      platform: schema.platforms,
      projectCount: count(schema.projects.id),
    })
    .from(schema.platforms)
    .leftJoin(schema.projects, eq(schema.projects.platformId, schema.platforms.id))
    .groupBy(schema.platforms.id)
    .orderBy(asc(schema.platforms.sortOrder), asc(schema.platforms.name));
}

export async function adminGetPlatform(id: string) {
  const platform = await db.query.platforms.findFirst({
    where: eq(schema.platforms.id, id),
    with: { projects: { orderBy: [asc(schema.projects.sortOrder), asc(schema.projects.name)] } },
  });
  if (!platform) throw notFound("Platform");
  const taskCounts = await db
    .select({ projectId: schema.tasks.projectId, n: count() })
    .from(schema.tasks)
    .innerJoin(schema.projects, eq(schema.projects.id, schema.tasks.projectId))
    .where(eq(schema.projects.platformId, id))
    .groupBy(schema.tasks.projectId);
  const byProject = new Map(taskCounts.map((r) => [r.projectId, r.n]));
  return { ...platform, projects: platform.projects.map((p) => ({ ...p, taskCount: byProject.get(p.id) ?? 0 })) };
}

export async function adminGetProject(id: string) {
  const project = await db.query.projects.findFirst({
    where: eq(schema.projects.id, id),
    with: { platform: true, tasks: { orderBy: asc(schema.tasks.position) } },
  });
  if (!project) throw notFound("Project");
  return project;
}

export async function adminListGuideImports(projectId: string) {
  return db.query.guideImports.findMany({
    where: eq(schema.guideImports.projectId, projectId),
    orderBy: desc(schema.guideImports.createdAt),
    columns: { markdown: false },
    limit: 20,
  });
}

export async function adminGetTask(id: string) {
  const task = await db.query.tasks.findFirst({
    where: eq(schema.tasks.id, id),
    with: { project: { with: { platform: true } } },
  });
  if (!task) throw notFound("Task");
  return task;
}

/** All tasks grouped for pickers (e.g. admin "grant access" dropdown). */
export async function adminListAllTasksForPicker() {
  return db
    .select({
      id: schema.tasks.id,
      position: schema.tasks.position,
      title: schema.tasks.title,
      isFree: schema.tasks.isFree,
      projectName: schema.projects.name,
      platformName: schema.platforms.name,
    })
    .from(schema.tasks)
    .innerJoin(schema.projects, eq(schema.projects.id, schema.tasks.projectId))
    .innerJoin(schema.platforms, eq(schema.platforms.id, schema.projects.platformId))
    .orderBy(asc(schema.platforms.name), asc(schema.projects.name), asc(schema.tasks.position));
}

// =========================================================== admin writes

export type PlatformInput = {
  id?: string;
  name: string;
  slug?: string;
  description: string;
  websiteUrl?: string;
  isActive: boolean;
  sortOrder: number;
};

export async function savePlatform(adminId: string, input: PlatformInput) {
  const values = {
    name: input.name,
    slug: slugify(input.slug || input.name),
    description: input.description,
    websiteUrl: input.websiteUrl ?? null,
    isActive: input.isActive,
    sortOrder: input.sortOrder,
  };
  if (!values.slug) throw new AppError("VALIDATION", "Invalid slug", { slug: "Use letters and numbers" });
  try {
    const [row] = input.id
      ? await db.update(schema.platforms).set(values).where(eq(schema.platforms.id, input.id)).returning()
      : await db.insert(schema.platforms).values(values).returning();
    if (!row) throw notFound("Platform");
    await audit({ actorId: adminId, action: "catalog.platform_saved", targetType: "platform", targetId: row.id, meta: { name: row.name } });
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw new AppError("CONFLICT", "Slug already used.", { slug: "Already used by another platform" });
    throw err;
  }
}

export type ProjectInput = {
  id?: string;
  platformId: string;
  name: string;
  slug?: string;
  description: string;
  status: ProjectStatus;
  priceRupees: number;
  isActive: boolean;
  sortOrder: number;
};

export async function saveProject(adminId: string, input: ProjectInput) {
  const values = {
    platformId: input.platformId,
    name: input.name,
    slug: slugify(input.slug || input.name),
    description: input.description,
    status: input.status,
    pricePerTaskPaise: Math.round(input.priceRupees * 100),
    isActive: input.isActive,
    sortOrder: input.sortOrder,
  };
  try {
    const [row] = input.id
      ? await db.update(schema.projects).set(values).where(eq(schema.projects.id, input.id)).returning()
      : await db.insert(schema.projects).values(values).returning();
    if (!row) throw notFound("Project");
    await audit({ actorId: adminId, action: "catalog.project_saved", targetType: "project", targetId: row.id, meta: { name: row.name } });
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw new AppError("CONFLICT", "Slug already used in this platform.", { slug: "Already used" });
    throw err;
  }
}

export type TaskInput = {
  id?: string;
  projectId: string;
  title: string;
  summary: string;
  content: string;
  submissionHint?: string;
  isFree: boolean;
  isPublished: boolean;
};

export async function saveTask(adminId: string, input: TaskInput) {
  const values = {
    title: input.title,
    summary: input.summary,
    content: input.content,
    submissionHint: input.submissionHint ?? null,
    isFree: input.isFree,
    isPublished: input.isPublished,
  };
  const row = await db.transaction(async (tx) => {
    if (input.id) {
      const [updated] = await tx.update(schema.tasks).set(values).where(eq(schema.tasks.id, input.id)).returning();
      return updated;
    }
    // New tasks go to the end. Lock the project row so two admins can't pick the same position.
    await tx.execute(sql`select id from ${schema.projects} where id = ${input.projectId} for update`);
    const [{ last }] = await tx
      .select({ last: max(schema.tasks.position) })
      .from(schema.tasks)
      .where(eq(schema.tasks.projectId, input.projectId));
    const [created] = await tx
      .insert(schema.tasks)
      .values({ ...values, projectId: input.projectId, position: (last ?? 0) + 1 })
      .returning();
    return created;
  });
  if (!row) throw notFound("Task");
  await audit({ actorId: adminId, action: "catalog.task_saved", targetType: "task", targetId: row.id, meta: { title: row.title } });
  return row;
}

/** Swap a task with its neighbour. Position 1 is always the free task, so order matters. */
export async function moveTask(adminId: string, taskId: string, direction: "up" | "down") {
  await db.transaction(async (tx) => {
    const task = await tx.query.tasks.findFirst({ where: eq(schema.tasks.id, taskId) });
    if (!task) throw notFound("Task");
    const targetPos = direction === "up" ? task.position - 1 : task.position + 1;
    const neighbour = await tx.query.tasks.findFirst({
      where: and(eq(schema.tasks.projectId, task.projectId), eq(schema.tasks.position, targetPos)),
    });
    if (!neighbour) return;
    // Three-step swap so the (project, position) unique index is never violated.
    await tx.update(schema.tasks).set({ position: -1 }).where(eq(schema.tasks.id, task.id));
    await tx.update(schema.tasks).set({ position: task.position }).where(eq(schema.tasks.id, neighbour.id));
    await tx.update(schema.tasks).set({ position: targetPos }).where(eq(schema.tasks.id, task.id));
  });
  await audit({ actorId: adminId, action: "catalog.task_saved", targetType: "task", targetId: taskId, meta: { moved: direction } });
}

/** Deletes a task and closes the gap in positions. Members' progress on it is removed too. */
export async function deleteTask(adminId: string, taskId: string) {
  const task = await db.transaction(async (tx) => {
    const [deleted] = await tx.delete(schema.tasks).where(eq(schema.tasks.id, taskId)).returning();
    if (!deleted) throw notFound("Task");
    const rest = await tx.query.tasks.findMany({
      where: eq(schema.tasks.projectId, deleted.projectId),
      orderBy: asc(schema.tasks.position),
    });
    // Renumber 1..n. Shift to negatives first to dodge the unique index.
    for (const t of rest) await tx.update(schema.tasks).set({ position: -t.position }).where(eq(schema.tasks.id, t.id));
    for (const [i, t] of rest.entries()) await tx.update(schema.tasks).set({ position: i + 1 }).where(eq(schema.tasks.id, t.id));
    return deleted;
  });
  await audit({ actorId: adminId, action: "catalog.task_deleted", targetType: "task", targetId: taskId, meta: { title: task.title } });
  return task;
}

// =========================================================== delete

/** Deletes a project with its tasks and everyone's progress on them. */
export async function deleteProject(adminId: string, projectId: string) {
  const [row] = await db.delete(schema.projects).where(eq(schema.projects.id, projectId)).returning();
  if (!row) throw notFound("Project");
  await audit({ actorId: adminId, action: "catalog.project_deleted", targetType: "project", targetId: projectId, meta: { name: row.name } });
  return row;
}

/** Deletes a platform with all its projects and tasks. */
export async function deletePlatform(adminId: string, platformId: string) {
  const [row] = await db.delete(schema.platforms).where(eq(schema.platforms.id, platformId)).returning();
  if (!row) throw notFound("Platform");
  await audit({ actorId: adminId, action: "catalog.platform_deleted", targetType: "platform", targetId: platformId, meta: { name: row.name } });
  return row;
}

// =========================================================== platform requests

export async function createPlatformRequest(input: {
  platformName: string;
  projectName?: string;
  contactName?: string;
  contact?: string;
  note?: string;
}) {
  const [row] = await db
    .insert(schema.platformRequests)
    .values({
      platformName: input.platformName,
      projectName: input.projectName ?? null,
      contactName: input.contactName ?? null,
      contact: input.contact ?? null,
      note: input.note ?? null,
    })
    .returning();
  await audit({ action: "platform_request.created", targetType: "platform_request", targetId: row.id, meta: { platform: row.platformName } });
  return row;
}

export async function listPlatformRequests() {
  return db.query.platformRequests.findMany({
    orderBy: [sql`case when ${schema.platformRequests.status} = 'NEW' then 0 else 1 end`, desc(schema.platformRequests.createdAt)],
    limit: 200,
  });
}

export async function newPlatformRequestCount() {
  const [row] = await db.select({ n: count() }).from(schema.platformRequests).where(eq(schema.platformRequests.status, "NEW"));
  return row?.n ?? 0;
}

export async function updatePlatformRequest(adminId: string, input: { requestId: string; status: "NEW" | "DONE" | "DISMISSED" }) {
  const [row] = await db
    .update(schema.platformRequests)
    .set({ status: input.status })
    .where(eq(schema.platformRequests.id, input.requestId))
    .returning();
  if (!row) throw notFound("Request");
  await audit({ actorId: adminId, action: "platform_request.updated", targetType: "platform_request", targetId: row.id, meta: { status: input.status } });
}

// =========================================================== guide import (preview → publish)

export type GuideEngine = "claude" | "headings";

async function projectTaskRefs(projectId: string, tx: Tx = db) {
  return tx.query.tasks.findMany({
    where: eq(schema.tasks.projectId, projectId),
    columns: { id: true, title: true, sourceKey: true, position: true },
  });
}

/**
 * Step 1: parse the guide (Claude or headings) and save it as a DRAFT import.
 * Nothing changes for members until the admin checks the preview and publishes.
 */
export async function previewProjectGuide(adminId: string, input: { projectId: string; markdown: string; engine: GuideEngine }) {
  const project = await db.query.projects.findFirst({ where: eq(schema.projects.id, input.projectId) });
  if (!project) throw notFound("Project");
  const existing = await projectTaskRefs(project.id);

  const parsed: ParsedTask[] =
    input.engine === "claude"
      ? await parseGuideWithClaude({ projectName: project.name, markdown: input.markdown, existing })
      : parseGuideByHeadings(input.markdown);
  if (parsed.length === 0) {
    throw new AppError("VALIDATION", "No tasks found.", { markdown: "Add headings: # Topic, then ## Task title" });
  }

  const plan = planGuideSync(existing, parsed);
  const [draft] = await db
    .insert(schema.guideImports)
    .values({
      projectId: project.id,
      adminId,
      engine: input.engine,
      status: "DRAFT",
      markdown: input.markdown,
      parsed,
      added: plan.ordered.filter((t) => !t.id).length,
      updated: plan.ordered.filter((t) => t.id).length,
      removed: plan.removedIds.length,
    })
    .returning({ id: schema.guideImports.id });
  await audit({ actorId: adminId, action: "catalog.guide_previewed", targetType: "project", targetId: project.id, meta: { importId: draft.id, engine: input.engine } });
  return draft;
}

/** What the preview page shows: each parsed task marked NEW or UPDATE, plus tasks that will be hidden. */
export async function getGuideImportPreview(importId: string) {
  const imp = await db.query.guideImports.findFirst({ where: eq(schema.guideImports.id, importId) });
  if (!imp) throw notFound("Import");
  const project = await db.query.projects.findFirst({ where: eq(schema.projects.id, imp.projectId), with: { platform: true } });
  if (!project) throw notFound("Project");
  const current = await db.query.tasks.findMany({
    where: eq(schema.tasks.projectId, imp.projectId),
    columns: { id: true, title: true, sourceKey: true, position: true, content: true, isPublished: true },
  });
  const plan = planGuideSync(current, (imp.parsed ?? []) as ParsedTask[]);
  const byId = new Map(current.map((t) => [t.id, t]));
  return {
    import: imp,
    project,
    tasks: plan.ordered.map((t, i) => {
      const before = t.id ? byId.get(t.id) : undefined;
      return {
        ...t,
        position: i + 1,
        change: !before ? ("NEW" as const) : before.content === t.content && before.title === t.title ? ("SAME" as const) : ("UPDATE" as const),
        previousTitle: before && before.title !== t.title ? before.title : null,
      };
    }),
    removed: plan.removedIds.map((id) => byId.get(id)!).filter((t) => t.isPublished),
  };
}

/**
 * Step 2: apply a DRAFT import.
 * - Tasks already in the project are matched (by Claude's match, else by title)
 *   and updated in place, so their ids — and every member's progress — survive.
 *   A task someone is working on right now shows the new guide immediately.
 * - New tasks are added; tasks missing from the guide are hidden, not deleted.
 * - Positions follow the guide's order (task 1 stays the free one).
 */
export async function publishGuideImport(adminId: string, importId: string) {
  return db.transaction(async (tx) => {
    const imp = await tx.query.guideImports.findFirst({ where: eq(schema.guideImports.id, importId) });
    if (!imp) throw notFound("Import");
    if (imp.status !== "DRAFT") throw new AppError("BAD_STATE", "This import was already published or discarded.");
    await tx.execute(sql`select id from ${schema.projects} where id = ${imp.projectId} for update`);

    const current = await projectTaskRefs(imp.projectId, tx);
    const plan = planGuideSync(current, (imp.parsed ?? []) as ParsedTask[]);
    const now = new Date();

    // Move everything out of the way of the (project, position) unique index.
    for (const t of current) await tx.update(schema.tasks).set({ position: -t.position - 1 }).where(eq(schema.tasks.id, t.id));

    let added = 0;
    let updated = 0;
    for (const [i, t] of plan.ordered.entries()) {
      const values = {
        position: i + 1,
        chapter: t.chapter,
        sourceKey: t.sourceKey,
        title: t.title.slice(0, 150),
        summary: t.summary.slice(0, 400),
        content: t.content,
        isPublished: true,
        removedFromGuideAt: null,
      };
      if (t.id) {
        await tx
          .update(schema.tasks)
          .set({ ...values, ...(t.submissionHint ? { submissionHint: t.submissionHint } : {}) })
          .where(eq(schema.tasks.id, t.id));
        updated++;
      } else {
        await tx.insert(schema.tasks).values({ ...values, projectId: imp.projectId, submissionHint: t.submissionHint ?? null });
        added++;
      }
    }
    for (const [i, id] of plan.removedIds.entries()) {
      await tx
        .update(schema.tasks)
        .set({ position: plan.ordered.length + i + 1, isPublished: false })
        .where(eq(schema.tasks.id, id));
      await tx.update(schema.tasks).set({ removedFromGuideAt: now }).where(and(eq(schema.tasks.id, id), isNull(schema.tasks.removedFromGuideAt)));
    }

    const result = { added, updated, removed: plan.removedIds.length };
    await tx.update(schema.projects).set({ guideMarkdown: imp.markdown, guideUpdatedAt: now }).where(eq(schema.projects.id, imp.projectId));
    await tx.update(schema.guideImports).set({ status: "PUBLISHED", publishedAt: now, ...result }).where(eq(schema.guideImports.id, imp.id));
    // Older drafts of this project are now out of date.
    await tx
      .update(schema.guideImports)
      .set({ status: "DISCARDED" })
      .where(and(eq(schema.guideImports.projectId, imp.projectId), eq(schema.guideImports.status, "DRAFT")));
    await audit({ actorId: adminId, action: "catalog.guide_imported", targetType: "project", targetId: imp.projectId, meta: { engine: imp.engine, ...result } }, tx);
    return { projectId: imp.projectId, ...result };
  });
}

export async function discardGuideImport(adminId: string, importId: string) {
  const [row] = await db
    .update(schema.guideImports)
    .set({ status: "DISCARDED" })
    .where(and(eq(schema.guideImports.id, importId), eq(schema.guideImports.status, "DRAFT")))
    .returning();
  if (!row) throw new AppError("BAD_STATE", "This import was already published or discarded.");
  await audit({ actorId: adminId, action: "catalog.guide_discarded", targetType: "project", targetId: row.projectId, meta: { importId } });
  return row;
}
