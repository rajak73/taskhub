import { describe, expect, it } from "vitest";
import { addMonths, nextSubscriptionState, nextSubscriptionStatus, unknownSubscriptionAction, UNKNOWN_SUBSCRIPTION_RETRY_MS, type SubscriptionState } from "./billing";
import type { BillingEvent } from "@/server/payments/types";

describe("addMonths", () => {
  const d = (s: string) => new Date(s);
  it("adds whole months", () => {
    expect(addMonths(d("2026-03-15T10:00:00Z"), 1).toISOString()).toBe("2026-04-15T10:00:00.000Z");
    expect(addMonths(d("2026-11-30T00:00:00Z"), 3).toISOString()).toBe("2027-02-28T00:00:00.000Z");
    expect(addMonths(d("2026-05-10T00:00:00Z"), 12).toISOString()).toBe("2027-05-10T00:00:00.000Z");
  });
  it("clamps to the end of a shorter month instead of spilling over", () => {
    expect(addMonths(d("2026-01-31T12:00:00Z"), 1).toISOString()).toBe("2026-02-28T12:00:00.000Z");
    expect(addMonths(d("2028-01-31T12:00:00Z"), 1).toISOString()).toBe("2028-02-29T12:00:00.000Z");
    expect(addMonths(d("2026-08-31T00:00:00Z"), 1).toISOString()).toBe("2026-09-30T00:00:00.000Z");
  });
});

describe("nextSubscriptionStatus", () => {
  it("maps provider events to statuses", () => {
    expect(nextSubscriptionStatus("PENDING", "activated")).toBe("ACTIVE");
    expect(nextSubscriptionStatus("ACTIVE", "past_due")).toBe("PAST_DUE");
    expect(nextSubscriptionStatus("PAST_DUE", "charged")).toBe("ACTIVE");
    expect(nextSubscriptionStatus("ACTIVE", "halted")).toBe("EXPIRED");
  });
  it("never revives a subscription the member cancelled", () => {
    expect(nextSubscriptionStatus("CANCELLED", "charged")).toBe("CANCELLED");
    expect(nextSubscriptionStatus("CANCELLED", "activated")).toBe("CANCELLED");
    expect(nextSubscriptionStatus("CANCELLED", "past_due")).toBe("CANCELLED");
    expect(nextSubscriptionStatus("CANCELLED", "completed")).toBe("EXPIRED");
  });
});

describe("nextSubscriptionState", () => {
  const t = (day: number) => new Date(Date.UTC(2026, 11, day));
  const pending: SubscriptionState = { status: "PENDING", currentPeriodEnd: null, lastEventAt: null };
  const activated: BillingEvent = { eventId: "1", providerSubscriptionId: "sub", kind: "activated", occurredAt: t(1), currentPeriodEnd: t(31) };
  const renewalFailed: BillingEvent = { eventId: "2", providerSubscriptionId: "sub", kind: "past_due", occurredAt: t(31), currentPeriodEnd: t(31) };
  const retryCharged: BillingEvent = { eventId: "3", providerSubscriptionId: "sub", kind: "charged", occurredAt: t(32), currentPeriodEnd: t(62) };
  const replay = (events: BillingEvent[]) => events.reduce((sub, ev) => nextSubscriptionState(sub, ev) ?? sub, pending);

  it("ends in the same state whatever order Razorpay delivers in", () => {
    const paid = { status: "ACTIVE", currentPeriodEnd: t(62), lastEventAt: t(32) };
    expect(replay([activated, renewalFailed, retryCharged])).toEqual(paid);
    expect(replay([activated, retryCharged, renewalFailed])).toEqual(paid);
    expect(replay([retryCharged, activated, renewalFailed])).toEqual(paid);
  });
  it("lets a newer event downgrade, and applies undated events", () => {
    const halted: BillingEvent = { eventId: "4", providerSubscriptionId: "sub", kind: "halted", occurredAt: t(40) };
    expect(replay([activated, retryCharged, halted])).toMatchObject({ status: "EXPIRED", currentPeriodEnd: t(62) });
    expect(nextSubscriptionState(pending, { kind: "activated", currentPeriodEnd: t(31) })).toEqual({ status: "ACTIVE", currentPeriodEnd: t(31), lastEventAt: null });
  });
});

describe("unknownSubscriptionAction", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  it("retries fresh or undated events so Razorpay redelivers them", () => {
    expect(unknownSubscriptionAction(undefined, now)).toBe("retry");
    expect(unknownSubscriptionAction(new Date(now.getTime() - 60_000), now)).toBe("retry");
  });
  it("parks old events instead of failing the webhook forever", () => {
    expect(unknownSubscriptionAction(new Date(now.getTime() - UNKNOWN_SUBSCRIPTION_RETRY_MS - 1), now)).toBe("park");
  });
});
