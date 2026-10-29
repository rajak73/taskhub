/**
 * Admin-side member management: review applicants, contact log, status,
 * per-task grants, dashboard numbers.
 */
import { and, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { audit } from "@/server/audit";
import { destroyAllSessionsFor } from "@/server/auth/session";
import { canChangeStatus } from "@/server/domain/access";
import { AppError, badState, notFound } from "@/server/errors";
import { hashPassword } from "@/server/auth/password";
import { createLoginId, createTempPassword } from "@/lib/ids";
import type { AccountStatus, ContactChannel } from "@/server/db/schema";
import { isUniqueViolation } from "./accounts";

export async function listMembers(filter: { status?: AccountStatus; q?: string }) {
  const where: SQL[] = [eq(schema.users.role, "MEMBER")];
  if (filter.status) where.push(eq(schema.users.status, filter.status));
  if (filter.q) {
    const like = `%${filter.q.replace(/[%_]/g, "\\$&")}%`;
    where.push(
      or(
        ilike(schema.users.fullName, like),
        ilike(schema.users.email, like),
        ilike(schema.users.alias, like),
        ilike(schema.users.loginId, like),
        ilike(schema.users.whatsapp, like),
      )!,
    );
  }
  return db
    .select({
      id: schema.users.id,
      fullName: schema.users.fullName,
      email: schema.users.email,
      alias: schema.users.alias,
      status: schema.users.status,
      loginId: schema.users.loginId,
      createdAt: schema.users.createdAt,
      phone: sql<string | null>`coalesce(${schema.users.whatsapp}, ${schema.onboardingProfiles.whatsapp}, ${schema.onboardingProfiles.phone})`,
      submittedAt: schema.onboardingProfiles.submittedAt,
    })
    .from(schema.users)
    .leftJoin(schema.onboardingProfiles, eq(schema.onboardingProfiles.userId, schema.users.id))
    .where(and(...where))
    .orderBy(desc(schema.users.createdAt))
    .limit(300);
}

export async function getMemberDetail(memberId: string) {
  const member = await db.query.users.findFirst({
    where: and(eq(schema.users.id, memberId), eq(schema.users.role, "MEMBER")),
    with: { profile: true },
  });
  if (!member) throw notFound("Member");

  const [contacts, grants, subs, platforms] = await Promise.all([
    db
      .select({
        id: schema.contactLogs.id,
        channel: schema.contactLogs.channel,
        note: schema.contactLogs.note,
        createdAt: schema.contactLogs.createdAt,
        adminName: schema.users.fullName,
      })
      .from(schema.contactLogs)
      .innerJoin(schema.users, eq(schema.users.id, schema.contactLogs.adminId))
      .where(eq(schema.contactLogs.memberId, memberId))
      .orderBy(desc(schema.contactLogs.createdAt)),
    db
      .select({
        id: schema.taskGrants.id,
        reason: schema.taskGrants.reason,
        expiresAt: schema.taskGrants.expiresAt,
        revokedAt: schema.taskGrants.revokedAt,
        createdAt: schema.taskGrants.createdAt,
        taskTitle: schema.tasks.title,
        taskPosition: schema.tasks.position,
        projectName: schema.projects.name,
      })
      .from(schema.taskGrants)
      .innerJoin(schema.tasks, eq(schema.tasks.id, schema.taskGrants.taskId))
      .innerJoin(schema.projects, eq(schema.projects.id, schema.tasks.projectId))
      .where(eq(schema.taskGrants.userId, memberId))
      .orderBy(desc(schema.taskGrants.createdAt)),
    db.query.subscriptions.findMany({
      where: eq(schema.subscriptions.userId, memberId),
      with: { plan: true },
      orderBy: desc(schema.subscriptions.createdAt),
    }),
    member.profile?.interestedPlatformIds.length
      ? db
          .select({ id: schema.platforms.id, name: schema.platforms.name })
          .from(schema.platforms)
          .where(inArray(schema.platforms.id, member.profile.interestedPlatformIds))
      : Promise.resolve([]),
  ]);

  return { member, contacts, grants, subscriptions: subs, interestedPlatforms: platforms };
}

export async function changeMemberStatus(adminId: string, input: { memberId: string; to: AccountStatus; reason?: string }) {
  const member = await db.query.users.findFirst({
    where: and(eq(schema.users.id, input.memberId), eq(schema.users.role, "MEMBER")),
  });
  if (!member) throw notFound("Member");
  if (member.status === input.to) return;
  if (!canChangeStatus(member.status, input.to)) {
    throw badState(`Can't change status from ${member.status} to ${input.to}.`);
  }
  if (input.to === "APPROVED" && !member.passwordHash) {
    throw badState("Use “Approve & create login” so the member gets a login ID and password.");
  }
  if ((input.to === "REJECTED" || input.to === "SUSPENDED") && !input.reason) {
    throw new AppError("VALIDATION", "Give a reason.", { reason: "Required for reject/suspend" });
  }

  await db
    .update(schema.users)
    .set({ status: input.to, statusReason: input.reason ?? null })
    .where(eq(schema.users.id, member.id));
  if (input.to === "SUSPENDED") await destroyAllSessionsFor(member.id); // kick them out now

  await audit({
    actorId: adminId,
    action: "member.status_changed",
    targetType: "user",
    targetId: member.id,
    meta: { from: member.status, to: input.to, reason: input.reason },
  });
}

export async function logContact(adminId: string, input: { memberId: string; channel: ContactChannel; note: string }) {
  const member = await db.query.users.findFirst({ where: eq(schema.users.id, input.memberId) });
  if (!member) throw notFound("Member");
  await db.insert(schema.contactLogs).values({ memberId: member.id, adminId, channel: input.channel, note: input.note });
  await audit({ actorId: adminId, action: "member.contact_logged", targetType: "user", targetId: member.id, meta: { channel: input.channel } });
}

// ----------------------------------------------------------- login issuing

/**
 * Approves a pending applicant (if needed) and issues a login ID + a fresh
 * temporary password. Also used to reset a member's password. The plain
 * password is returned once for the admin to send; only its hash is stored.
 */
export async function issueLogin(adminId: string, memberId: string): Promise<{ loginId: string; password: string; whatsapp: string | null; name: string }> {
  const member = await db.query.users.findFirst({
    where: and(eq(schema.users.id, memberId), eq(schema.users.role, "MEMBER")),
    with: { profile: true },
  });
  if (!member) throw notFound("Member");
  if (member.status === "SUSPENDED" || member.status === "REJECTED") {
    throw badState("Re-activate this account before issuing a login.");
  }

  const password = createTempPassword();
  const passwordHash = await hashPassword(password);
  const status: AccountStatus = member.status === "PENDING_REVIEW" || member.status === "PENDING_FORM" ? "APPROVED" : member.status;

  for (let attempt = 0; attempt < 5; attempt++) {
    const loginId = member.loginId ?? createLoginId(member.fullName);
    try {
      await db
        .update(schema.users)
        .set({ loginId, passwordHash, mustChangePassword: true, status, statusReason: null })
        .where(eq(schema.users.id, member.id));
      await destroyAllSessionsFor(member.id);
      await audit({
        actorId: adminId,
        action: "member.login_issued",
        targetType: "user",
        targetId: member.id,
        meta: { loginId, reset: Boolean(member.passwordHash) },
      });
      return { loginId, password, whatsapp: member.whatsapp ?? member.profile?.whatsapp ?? member.profile?.phone ?? null, name: member.fullName };
    } catch (err) {
      if (!member.loginId && isUniqueViolation(err, "users_login_id_unique")) continue;
      throw err;
    }
  }
  throw new Error("Could not generate a unique login ID");
}

// ----------------------------------------------------------- grants (admin unlock)

export async function grantTask(
  adminId: string,
  input: { memberId: string; taskId: string; reason?: string; expiresAt?: Date },
) {
  const task = await db.query.tasks.findFirst({ where: eq(schema.tasks.id, input.taskId) });
  if (!task) throw notFound("Task");
  const values = {
    grantedBy: adminId,
    reason: input.reason ?? null,
    expiresAt: input.expiresAt ?? null,
    revokedAt: null,
  };
  await db
    .insert(schema.taskGrants)
    .values({ userId: input.memberId, taskId: input.taskId, ...values })
    .onConflictDoUpdate({ target: [schema.taskGrants.userId, schema.taskGrants.taskId], set: { ...values, createdAt: new Date() } });
  await audit({ actorId: adminId, action: "grant.created", targetType: "user", targetId: input.memberId, meta: { taskId: input.taskId } });
}

export async function revokeGrant(adminId: string, grantId: string) {
  const [row] = await db
    .update(schema.taskGrants)
    .set({ revokedAt: new Date() })
    .where(eq(schema.taskGrants.id, grantId))
    .returning();
  if (!row) throw notFound("Grant");
  await audit({ actorId: adminId, action: "grant.revoked", targetType: "user", targetId: row.userId, meta: { taskId: row.taskId } });
}

// ----------------------------------------------------------- dashboard

export async function adminStats() {
  const [byStatus, submissions, activeSubs] = await Promise.all([
    db
      .select({ status: schema.users.status, n: count() })
      .from(schema.users)
      .where(eq(schema.users.role, "MEMBER"))
      .groupBy(schema.users.status),
    db.select({ n: count() }).from(schema.taskProgress).where(eq(schema.taskProgress.status, "SUBMITTED")),
    db.select({ n: count() }).from(schema.subscriptions).where(eq(schema.subscriptions.status, "ACTIVE")),
  ]);
  const statusCount = Object.fromEntries(byStatus.map((r) => [r.status, r.n])) as Partial<Record<AccountStatus, number>>;
  return {
    pendingReview: statusCount.PENDING_REVIEW ?? 0,
    approved: statusCount.APPROVED ?? 0,
    pendingForm: statusCount.PENDING_FORM ?? 0,
    suspended: statusCount.SUSPENDED ?? 0,
    locked: statusCount.LOCKED ?? 0,
    submissionsWaiting: submissions[0]?.n ?? 0,
    activeSubscriptions: activeSubs[0]?.n ?? 0,
  };
}

export async function listAuditLog(limit = 200) {
  return db
    .select({
      id: schema.auditLogs.id,
      action: schema.auditLogs.action,
      targetType: schema.auditLogs.targetType,
      targetId: schema.auditLogs.targetId,
      meta: schema.auditLogs.meta,
      createdAt: schema.auditLogs.createdAt,
      actorName: schema.users.fullName,
      actorRole: schema.users.role,
    })
    .from(schema.auditLogs)
    .leftJoin(schema.users, eq(schema.users.id, schema.auditLogs.actorId))
    .orderBy(desc(schema.auditLogs.createdAt))
    .limit(limit);
}
