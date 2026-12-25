/**
 * Pure billing rules (no database), so they can be unit-tested.
 */
import type { BillingEvent } from "@/server/payments/types";
import type { SubscriptionStatus } from "@/server/db/schema";

const STATUS_FOR: Record<BillingEvent["kind"], SubscriptionStatus> = {
  activated: "ACTIVE",
  charged: "ACTIVE",
  past_due: "PAST_DUE",
  halted: "EXPIRED",
  cancelled: "CANCELLED",
  completed: "EXPIRED",
};

/** Events that would turn a subscription back on. */
const REVIVING: ReadonlySet<BillingEvent["kind"]> = new Set(["activated", "charged", "past_due"]);

/**
 * The status a subscription moves to on an event. A member's own cancellation wins
 * over a late "activated" / "charged" / "past_due" for the same period: it keeps
 * access until currentPeriodEnd and is never silently revived.
 */
export function nextSubscriptionStatus(current: SubscriptionStatus, kind: BillingEvent["kind"]): SubscriptionStatus {
  if (current === "CANCELLED" && REVIVING.has(kind)) return "CANCELLED";
  return STATUS_FOR[kind];
}

export type SubscriptionState = { status: SubscriptionStatus; currentPeriodEnd: Date | null; lastEventAt: Date | null };

/**
 * The subscription after an event, or null if the event is stale. Razorpay doesn't deliver
 * in order, so an event older than the newest one applied (a late "pending" after a renewal
 * was charged) must not roll the subscription back. Undated events (checkout, mock) always apply.
 */
export function nextSubscriptionState(
  sub: SubscriptionState,
  ev: Pick<BillingEvent, "kind" | "occurredAt" | "currentPeriodEnd">,
): SubscriptionState | null {
  if (ev.occurredAt && sub.lastEventAt && ev.occurredAt < sub.lastEventAt) return null;
  return {
    status: nextSubscriptionStatus(sub.status, ev.kind),
    currentPeriodEnd: ev.currentPeriodEnd ?? sub.currentPeriodEnd,
    lastEventAt: ev.occurredAt ?? sub.lastEventAt,
  };
}

/**
 * Adds calendar months without overflowing into the month after:
 * 31 Jan + 1 month = 28/29 Feb (not 3 Mar). Works in UTC so the server's time zone doesn't matter.
 */
export function addMonths(date: Date, months: number): Date {
  const d = new Date(date.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

/**
 * How long a webhook for a subscription we don't know yet is retried. Razorpay can
 * deliver an event before our row exists (the row is inserted after the create-subscription
 * API call returns). Within this window we answer 500 so Razorpay retries; after it, the
 * event is parked in the audit log (Razorpay disables a webhook that fails for 24 hours).
 */
export const UNKNOWN_SUBSCRIPTION_RETRY_MS = 6 * 60 * 60 * 1000;

export function unknownSubscriptionAction(occurredAt: Date | undefined, now = new Date()): "retry" | "park" {
  if (!occurredAt) return "retry";
  return now.getTime() - occurredAt.getTime() < UNKNOWN_SUBSCRIPTION_RETRY_MS ? "retry" : "park";
}
