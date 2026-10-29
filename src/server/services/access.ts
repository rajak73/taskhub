/**
 * Loads what a member owns (subscriptions + admin grants) once, then answers
 * access questions for any number of tasks with the pure rules in
 * `domain/access.ts`. Every screen that shows lock icons uses this.
 */
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { evaluateTaskAccess, isSubscriptionEntitled, type TaskAccess, type TaskLike } from "@/server/domain/access";
import { getSettings } from "./settings";

export type AccessContext = {
  hasPaidAccess: boolean;
  paymentsEnabled: boolean;
  check(task: TaskLike & { id: string }): TaskAccess;
};

export async function loadAccessContext(userId: string, now = new Date()): Promise<AccessContext> {
  const [subs, grants, settings] = await Promise.all([
    db
      .select({ status: schema.subscriptions.status, currentPeriodEnd: schema.subscriptions.currentPeriodEnd })
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.userId, userId)),
    db
      .select({ taskId: schema.taskGrants.taskId, expiresAt: schema.taskGrants.expiresAt, revokedAt: schema.taskGrants.revokedAt })
      .from(schema.taskGrants)
      .where(eq(schema.taskGrants.userId, userId)),
    getSettings(),
  ]);
  const grantByTask = new Map(grants.map((g) => [g.taskId, g]));

  return {
    hasPaidAccess: subs.some((s) => isSubscriptionEntitled(s, now)),
    paymentsEnabled: settings.paymentsEnabled,
    check: (task) =>
      evaluateTaskAccess({ task, subscriptions: subs, grant: grantByTask.get(task.id), paymentsEnabled: settings.paymentsEnabled, now }),
  };
}

/** Progress rows for a set of tasks, keyed by task id. */
export async function loadProgressMap(userId: string, taskIds: string[]) {
  if (taskIds.length === 0) return new Map<string, typeof schema.taskProgress.$inferSelect>();
  const rows = await db.query.taskProgress.findMany({
    where: (p, { and }) => and(eq(p.userId, userId), inArray(p.taskId, taskIds)),
  });
  return new Map(rows.map((r) => [r.taskId, r]));
}
