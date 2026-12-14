/**
 * Plans and subscriptions. All state changes go through `applyBillingEvents`
 * — whether they come from a Razorpay webhook or the dev mock checkout —
 * so there's exactly one place that decides what a payment means.
 */
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { audit } from "@/server/audit";
import { payments, type BillingEvent, type CheckoutInstructions } from "@/server/payments";
import { isSubscriptionEntitled } from "@/server/domain/access";
import { addMonths, nextSubscriptionStatus, unknownSubscriptionAction } from "@/server/domain/billing";
import { AppError, badState, notFound } from "@/server/errors";
import { createId } from "@/lib/ids";
import { isUniqueViolation } from "./accounts";
import type { SubscriptionStatus, User } from "@/server/db/schema";

// =========================================================== plans

export async function listActivePlans() {
  return db.query.plans.findMany({ where: eq(schema.plans.isActive, true), orderBy: asc(schema.plans.amountPaise) });
}

export async function adminListPlans() {
  return db.query.plans.findMany({ orderBy: asc(schema.plans.amountPaise) });
}

export type PlanInput = {
  id?: string;
  code: string;
  name: string;
  description: string;
  amountRupees: number;
  intervalMonths: number;
  providerPlanId?: string;
  isActive: boolean;
};

export async function savePlan(adminId: string, input: PlanInput) {
  const values = {
    code: input.code,
    name: input.name,
    description: input.description,
    amountPaise: Math.round(input.amountRupees * 100),
    intervalMonths: input.intervalMonths,
    providerPlanId: input.providerPlanId ?? null,
    isActive: input.isActive,
  };
  try {
    const [row] = input.id
      ? await db.update(schema.plans).set(values).where(eq(schema.plans.id, input.id)).returning()
      : await db.insert(schema.plans).values(values).returning();
    if (!row) throw notFound("Plan");
    await audit({ actorId: adminId, action: "plan.saved", targetType: "plan", targetId: row.id, meta: { code: row.code } });
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw new AppError("CONFLICT", "Plan code already used.", { code: "Already used" });
    throw err;
  }
}

// =========================================================== member

export async function getMemberBilling(userId: string) {
  const subs = await db.query.subscriptions.findMany({
    where: eq(schema.subscriptions.userId, userId),
    with: { plan: true },
    orderBy: desc(schema.subscriptions.createdAt),
  });
  const history = await db.query.payments.findMany({
    where: eq(schema.payments.userId, userId),
    orderBy: desc(schema.payments.createdAt),
    limit: 24,
  });
  const entitled = subs.find((s) => isSubscriptionEntitled(s));
  const pending = subs.find((s) => s.status === "PENDING");
  return { current: entitled ?? null, pending: pending ?? null, subscriptions: subs, payments: history };
}

/** Creates (or reuses) a pending subscription. The member then pays on the checkout page. */
export async function startSubscription(user: User, planId: string): Promise<{ providerSubscriptionId: string }> {
  const plan = await db.query.plans.findFirst({ where: and(eq(schema.plans.id, planId), eq(schema.plans.isActive, true)) });
  if (!plan) throw notFound("Plan");

  const existing = await db.query.subscriptions.findMany({ where: eq(schema.subscriptions.userId, user.id) });
  if (existing.some((s) => s.status === "ACTIVE" && isSubscriptionEntitled(s))) {
    throw badState("You already have an active subscription.");
  }

  const provider = payments();
  const reusable = existing.find((s) => s.status === "PENDING" && s.planId === plan.id && s.provider === provider.name);
  if (reusable) return { providerSubscriptionId: reusable.providerSubscriptionId };

  const { providerSubscriptionId } = await provider.createSubscription({
    providerPlanId: plan.providerPlanId,
    intervalMonths: plan.intervalMonths,
    user,
  });
  const [sub] = await db
    .insert(schema.subscriptions)
    .values({ userId: user.id, planId: plan.id, provider: provider.name, providerSubscriptionId })
    .returning();
  await audit({ actorId: user.id, action: "subscription.created", targetType: "subscription", targetId: sub.id, meta: { plan: plan.code } });
  return { providerSubscriptionId };
}

/** What the checkout page needs to show the payment UI for a member's pending subscription. */
export async function getCheckout(user: User, providerSubscriptionId: string): Promise<{
  instructions: CheckoutInstructions;
  plan: { name: string; description: string; amountPaise: number; intervalMonths: number };
  status: SubscriptionStatus;
}> {
  const sub = await db.query.subscriptions.findFirst({
    where: and(eq(schema.subscriptions.providerSubscriptionId, providerSubscriptionId), eq(schema.subscriptions.userId, user.id)),
    with: { plan: true },
  });
  if (!sub) throw notFound("Subscription");
  const provider = payments();
  if (sub.provider !== provider.name) throw badState("This checkout was created with a different payment provider.");
  return {
    instructions: provider.checkoutFor({
      providerSubscriptionId,
      planName: sub.plan.name,
      planDescription: sub.plan.description,
      user,
    }),
    plan: sub.plan,
    status: sub.status,
  };
}

export async function cancelSubscription(actorId: string, subscriptionId: string, opts: { asAdmin: boolean }) {
  const sub = await db.query.subscriptions.findFirst({ where: eq(schema.subscriptions.id, subscriptionId) });
  if (!sub || (!opts.asAdmin && sub.userId !== actorId)) throw notFound("Subscription");
  if (!["ACTIVE", "PAST_DUE", "PENDING"].includes(sub.status)) throw badState("This subscription isn't active.");

  if (sub.status !== "PENDING") await payments().cancelSubscription(sub.providerSubscriptionId);
  await db
    .update(schema.subscriptions)
    // Cancelled keeps access until currentPeriodEnd (see domain/access.ts).
    .set({ status: sub.status === "PENDING" ? "EXPIRED" : "CANCELLED", cancelledAt: new Date() })
    .where(eq(schema.subscriptions.id, sub.id));
  await audit({ actorId, action: "subscription.cancelled", targetType: "subscription", targetId: sub.id, meta: { asAdmin: opts.asAdmin } });
}

// =========================================================== events (webhooks + mock)

/** Thrown for an event whose subscription row doesn't exist yet; the webhook answers 500 so it's redelivered. */
export class UnknownSubscriptionError extends Error {}

/**
 * Idempotent: re-delivered events (same eventId) are ignored. An event for a subscription we
 * don't know yet is NOT recorded as processed (the transaction rolls back), so the provider
 * retries it; once it's too old to be a race, it's parked in the audit log instead.
 */
export async function applyBillingEvents(providerName: string, events: BillingEvent[]): Promise<void> {
  for (const ev of events) {
    await db.transaction(async (tx) => {
      const fresh = await tx
        .insert(schema.webhookEvents)
        .values({ id: `${providerName}:${ev.eventId}`, provider: providerName, type: ev.kind })
        .onConflictDoNothing()
        .returning();
      if (fresh.length === 0) return; // already processed

      const sub = await tx.query.subscriptions.findFirst({
        where: eq(schema.subscriptions.providerSubscriptionId, ev.providerSubscriptionId),
      });
      if (!sub) {
        if (unknownSubscriptionAction(ev.occurredAt) === "retry") {
          throw new UnknownSubscriptionError(`${providerName} event ${ev.eventId} for unknown subscription ${ev.providerSubscriptionId}`);
        }
        console.warn("[billing] parking old event for unknown subscription", providerName, ev.providerSubscriptionId);
        await audit(
          {
            action: "billing.event_unmatched",
            targetType: "subscription",
            targetId: ev.providerSubscriptionId,
            meta: { provider: providerName, eventId: ev.eventId, event: ev.kind, payment: ev.payment ?? null },
          },
          tx,
        );
        return;
      }

      // A member's own cancellation wins over a late "activated" / "charged" for the same period.
      const status = nextSubscriptionStatus(sub.status, ev.kind);
      await tx
        .update(schema.subscriptions)
        .set({ status, ...(ev.currentPeriodEnd ? { currentPeriodEnd: ev.currentPeriodEnd } : {}) })
        .where(eq(schema.subscriptions.id, sub.id));

      if (ev.payment) {
        await tx
          .insert(schema.payments)
          .values({
            userId: sub.userId,
            subscriptionId: sub.id,
            provider: providerName,
            providerPaymentId: ev.payment.providerPaymentId,
            amountPaise: ev.payment.amountPaise,
            status: ev.payment.status,
          })
          .onConflictDoNothing();
      }

      await audit(
        { action: "subscription.updated", targetType: "subscription", targetId: sub.id, meta: { event: ev.kind, from: sub.status, to: status } },
        tx,
      );
    });
  }
}

/** Dev-only: simulates what Razorpay would send after a checkout. */
export async function simulateMockPayment(userId: string, providerSubscriptionId: string, outcome: "success" | "failure") {
  if (payments().name !== "mock") throw new AppError("FORBIDDEN", "Mock payments are disabled.");
  const sub = await db.query.subscriptions.findFirst({
    where: and(eq(schema.subscriptions.providerSubscriptionId, providerSubscriptionId), eq(schema.subscriptions.userId, userId)),
    with: { plan: true },
  });
  if (!sub) throw notFound("Subscription");

  const periodEnd = addMonths(new Date(), sub.plan.intervalMonths);
  const paymentId = `mock_pay_${createId()}`;

  await applyBillingEvents("mock", [
    outcome === "success"
      ? {
          eventId: `charged:${paymentId}`,
          kind: "charged",
          providerSubscriptionId,
          currentPeriodEnd: periodEnd,
          payment: { providerPaymentId: paymentId, amountPaise: sub.plan.amountPaise, status: "CAPTURED" },
        }
      : {
          eventId: `failed:${paymentId}`,
          kind: sub.status === "PENDING" ? "halted" : "past_due",
          providerSubscriptionId,
          payment: { providerPaymentId: paymentId, amountPaise: sub.plan.amountPaise, status: "FAILED" },
        },
  ]);
}

/** Razorpay checkout success callback: verify signature, then mark the payment while the webhook catches up. */
export async function confirmRazorpayCheckout(
  userId: string,
  input: { paymentId: string; subscriptionId: string; signature: string },
) {
  const provider = payments();
  if (!provider.verifyCheckoutSignature?.(input)) throw new AppError("FORBIDDEN", "Payment could not be verified.");
  const sub = await db.query.subscriptions.findFirst({
    where: and(eq(schema.subscriptions.providerSubscriptionId, input.subscriptionId), eq(schema.subscriptions.userId, userId)),
    with: { plan: true },
  });
  if (!sub) throw notFound("Subscription");

  // Provisional period end; the subscription.charged webhook overwrites it with the exact value.
  const periodEnd = addMonths(new Date(), sub.plan.intervalMonths);
  await applyBillingEvents(provider.name, [
    {
      eventId: `checkout:${input.paymentId}`,
      kind: "activated",
      providerSubscriptionId: input.subscriptionId,
      currentPeriodEnd: sub.currentPeriodEnd ?? periodEnd,
      payment: { providerPaymentId: input.paymentId, amountPaise: sub.plan.amountPaise, status: "CAPTURED" },
    },
  ]);
}

// =========================================================== admin

export async function adminListSubscriptions(statuses?: SubscriptionStatus[]) {
  return db
    .select({
      id: schema.subscriptions.id,
      status: schema.subscriptions.status,
      provider: schema.subscriptions.provider,
      currentPeriodEnd: schema.subscriptions.currentPeriodEnd,
      createdAt: schema.subscriptions.createdAt,
      memberId: schema.users.id,
      memberName: schema.users.fullName,
      memberAlias: schema.users.alias,
      planName: schema.plans.name,
      amountPaise: schema.plans.amountPaise,
    })
    .from(schema.subscriptions)
    .innerJoin(schema.users, eq(schema.users.id, schema.subscriptions.userId))
    .innerJoin(schema.plans, eq(schema.plans.id, schema.subscriptions.planId))
    .where(statuses?.length ? inArray(schema.subscriptions.status, statuses) : undefined)
    .orderBy(desc(schema.subscriptions.createdAt))
    .limit(300);
}
