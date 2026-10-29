import { describe, expect, it } from "vitest";
import { canChangeStatus, evaluateTaskAccess, isGrantActive, isSubscriptionEntitled } from "./access";

const now = new Date("2026-10-27T12:00:00Z");
const days = (n: number) => new Date(now.getTime() + n * 86_400_000);
const paid = { position: 2, isFree: false, isPublished: true };

describe("evaluateTaskAccess", () => {
  it("opens every published task when payments are switched off", () => {
    expect(evaluateTaskAccess({ task: paid, subscriptions: [], paymentsEnabled: false, now })).toEqual({ allowed: true, reason: "FREE" });
    expect(evaluateTaskAccess({ task: { ...paid, isPublished: false }, subscriptions: [], paymentsEnabled: false, now })).toEqual({
      allowed: false,
      lock: "NOT_PUBLISHED",
    });
  });
  it("opens task 1 for free", () => {
    expect(evaluateTaskAccess({ task: { ...paid, position: 1 }, subscriptions: [], now })).toEqual({ allowed: true, reason: "FREE" });
  });
  it("opens tasks explicitly marked free", () => {
    expect(evaluateTaskAccess({ task: { ...paid, isFree: true }, subscriptions: [], now }).allowed).toBe(true);
  });
  it("locks task 2 without subscription or grant", () => {
    expect(evaluateTaskAccess({ task: paid, subscriptions: [], now })).toEqual({ allowed: false, lock: "NEEDS_SUBSCRIPTION" });
  });
  it("opens task 2 with an active subscription", () => {
    const r = evaluateTaskAccess({ task: paid, subscriptions: [{ status: "ACTIVE", currentPeriodEnd: days(10) }], now });
    expect(r).toEqual({ allowed: true, reason: "SUBSCRIPTION" });
  });
  it("opens task 2 with an admin grant", () => {
    const r = evaluateTaskAccess({ task: paid, subscriptions: [], grant: { expiresAt: null, revokedAt: null }, now });
    expect(r).toEqual({ allowed: true, reason: "GRANT" });
  });
  it("never opens unpublished tasks, even free ones", () => {
    const r = evaluateTaskAccess({ task: { ...paid, position: 1, isPublished: false }, subscriptions: [], now });
    expect(r).toEqual({ allowed: false, lock: "NOT_PUBLISHED" });
  });
});

describe("isSubscriptionEntitled", () => {
  it("handles ACTIVE within period and after grace", () => {
    expect(isSubscriptionEntitled({ status: "ACTIVE", currentPeriodEnd: days(5) }, now)).toBe(true);
    expect(isSubscriptionEntitled({ status: "ACTIVE", currentPeriodEnd: days(-2) }, now)).toBe(true); // grace
    expect(isSubscriptionEntitled({ status: "ACTIVE", currentPeriodEnd: days(-4) }, now)).toBe(false);
  });
  it("PAST_DUE keeps access only during grace", () => {
    expect(isSubscriptionEntitled({ status: "PAST_DUE", currentPeriodEnd: days(-1) }, now)).toBe(true);
    expect(isSubscriptionEntitled({ status: "PAST_DUE", currentPeriodEnd: days(-10) }, now)).toBe(false);
  });
  it("CANCELLED keeps access until period end, no grace", () => {
    expect(isSubscriptionEntitled({ status: "CANCELLED", currentPeriodEnd: days(3) }, now)).toBe(true);
    expect(isSubscriptionEntitled({ status: "CANCELLED", currentPeriodEnd: days(-1) }, now)).toBe(false);
  });
  it("PENDING and EXPIRED never give access", () => {
    expect(isSubscriptionEntitled({ status: "PENDING", currentPeriodEnd: days(30) }, now)).toBe(false);
    expect(isSubscriptionEntitled({ status: "EXPIRED", currentPeriodEnd: days(30) }, now)).toBe(false);
  });
});

describe("isGrantActive", () => {
  it("respects revoke and expiry", () => {
    expect(isGrantActive({ expiresAt: null, revokedAt: null }, now)).toBe(true);
    expect(isGrantActive({ expiresAt: days(1), revokedAt: null }, now)).toBe(true);
    expect(isGrantActive({ expiresAt: days(-1), revokedAt: null }, now)).toBe(false);
    expect(isGrantActive({ expiresAt: null, revokedAt: days(-1) }, now)).toBe(false);
  });
});

describe("canChangeStatus", () => {
  it("allows the review flow and blocks nonsense", () => {
    expect(canChangeStatus("PENDING_REVIEW", "APPROVED")).toBe(true);
    expect(canChangeStatus("APPROVED", "SUSPENDED")).toBe(true);
    expect(canChangeStatus("SUSPENDED", "APPROVED")).toBe(true);
    expect(canChangeStatus("PENDING_FORM", "APPROVED")).toBe(false);
    expect(canChangeStatus("APPROVED", "PENDING_FORM")).toBe(false);
  });
});
