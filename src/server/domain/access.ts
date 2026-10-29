/**
 * Pure business rules for "can this member open this task?".
 * No database, no framework — so they are easy to unit test and every
 * screen and service uses exactly the same logic.
 */
import type { SubscriptionStatus } from "@/server/db/schema";

/** Days a member keeps access after a failed renewal before tasks lock. */
export const GRACE_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export type SubscriptionLike = {
  status: SubscriptionStatus;
  currentPeriodEnd: Date | null;
};

export type GrantLike = {
  expiresAt: Date | null;
  revokedAt: Date | null;
};

export type TaskLike = {
  position: number;
  isFree: boolean;
  isPublished: boolean;
};

export type AccessReason = "FREE" | "SUBSCRIPTION" | "GRANT";
export type LockReason = "NOT_PUBLISHED" | "NEEDS_SUBSCRIPTION";

export type TaskAccess =
  | { allowed: true; reason: AccessReason }
  | { allowed: false; lock: LockReason };

/** The first task of every project is free, plus any task marked free. */
export function isFreeTask(task: Pick<TaskLike, "position" | "isFree">): boolean {
  return task.isFree || task.position === 1;
}

/** Does this subscription currently give paid access? */
export function isSubscriptionEntitled(sub: SubscriptionLike | null | undefined, now = new Date()): boolean {
  if (!sub) return false;
  const end = sub.currentPeriodEnd?.getTime();
  switch (sub.status) {
    case "ACTIVE":
      // Trust ACTIVE, but if the provider stopped telling us about renewals,
      // stop access after the paid period plus grace.
      return end === undefined || now.getTime() <= end + GRACE_DAYS * DAY_MS;
    case "PAST_DUE":
      return end !== undefined && now.getTime() <= end + GRACE_DAYS * DAY_MS;
    case "CANCELLED":
      // Cancelled keeps access until the end of what they already paid for.
      return end !== undefined && now.getTime() <= end;
    default:
      return false;
  }
}

/** Is this admin grant usable right now? */
export function isGrantActive(grant: GrantLike | null | undefined, now = new Date()): boolean {
  if (!grant || grant.revokedAt) return false;
  return !grant.expiresAt || grant.expiresAt.getTime() > now.getTime();
}

export function evaluateTaskAccess(input: {
  task: TaskLike;
  subscriptions: SubscriptionLike[];
  grant?: GrantLike | null;
  /** Admin switch. When payments are off, every published task is free. Defaults to on. */
  paymentsEnabled?: boolean;
  now?: Date;
}): TaskAccess {
  const now = input.now ?? new Date();
  if (!input.task.isPublished) return { allowed: false, lock: "NOT_PUBLISHED" };
  if (input.paymentsEnabled === false || isFreeTask(input.task)) return { allowed: true, reason: "FREE" };
  if (isGrantActive(input.grant, now)) return { allowed: true, reason: "GRANT" };
  if (input.subscriptions.some((s) => isSubscriptionEntitled(s, now))) {
    return { allowed: true, reason: "SUBSCRIPTION" };
  }
  return { allowed: false, lock: "NEEDS_SUBSCRIPTION" };
}

/** Allowed transitions of a member's account status (admin actions). */
const STATUS_TRANSITIONS: Record<string, readonly string[]> = {
  PENDING_FORM: ["REJECTED"],
  PENDING_REVIEW: ["APPROVED", "REJECTED"],
  APPROVED: ["SUSPENDED"],
  REJECTED: ["PENDING_REVIEW", "APPROVED"],
  SUSPENDED: ["APPROVED"],
  // LOCKED is set by the device check; the admin resolves it from the Devices card
  // (allowing a device unlocks), or suspends the account.
  LOCKED: ["SUSPENDED"],
};

export function canChangeStatus(from: string, to: string): boolean {
  return STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export function allowedStatusChanges(from: string): string[] {
  return [...(STATUS_TRANSITIONS[from] ?? [])];
}
