import { createHmac, timingSafeEqual } from "node:crypto";
import { AppError } from "@/server/errors";
import type { BillingEvent, CheckoutInstructions, PaymentProvider } from "./types";

const API = "https://api.razorpay.com/v1";
/** Razorpay API calls happen inside user requests; never let a hung connection hang the page. */
const API_TIMEOUT_MS = 15_000;

function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

const hmac = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("hex");

type RzpSubscription = { id: string; current_end?: number | null };
type RzpPayment = { id: string; amount: number; status: string };

const EVENT_MAP: Record<string, BillingEvent["kind"]> = {
  "subscription.activated": "activated",
  "subscription.charged": "charged",
  "subscription.pending": "past_due", // renewal failed, Razorpay is retrying
  "subscription.halted": "halted", // all retries failed
  "subscription.cancelled": "cancelled",
  "subscription.completed": "completed",
};

export function createRazorpayProvider(cfg: { keyId: string; keySecret: string; webhookSecret: string; appName: string }): PaymentProvider {
  const auth = "Basic " + Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64");

  async function call<T>(path: string, body: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${API}${path}`, {
        method: "POST",
        headers: { Authorization: auth, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(API_TIMEOUT_MS),
      });
    } catch (err) {
      console.error("[razorpay]", path, err instanceof Error ? err.name : err);
      throw new AppError("BAD_STATE", "Payment service error. Please try again in a minute.");
    }
    if (!res.ok) {
      const text = await res.text();
      console.error("[razorpay]", path, res.status, text);
      throw new AppError("BAD_STATE", "Payment service error. Please try again in a minute.");
    }
    return (await res.json()) as T;
  }

  return {
    name: "razorpay",

    async createSubscription({ providerPlanId, intervalMonths, user }) {
      if (!providerPlanId) throw new AppError("BAD_STATE", "This plan isn't linked to Razorpay yet. Ask the admin.");
      const sub = await call<RzpSubscription>("/subscriptions", {
        plan_id: providerPlanId,
        total_count: Math.max(1, Math.floor(120 / intervalMonths)), // up to ~10 years of renewals
        customer_notify: 1,
        notes: { userId: user.id },
      });
      return { providerSubscriptionId: sub.id };
    },

    checkoutFor({ providerSubscriptionId, planName, planDescription, user }): CheckoutInstructions {
      return {
        type: "razorpay",
        keyId: cfg.keyId,
        subscriptionId: providerSubscriptionId,
        name: cfg.appName,
        description: `${planName} — ${planDescription}`.slice(0, 250),
        prefill: { email: user.email, name: user.fullName },
      };
    },

    async cancelSubscription(id) {
      await call(`/subscriptions/${encodeURIComponent(id)}/cancel`, { cancel_at_cycle_end: 1 });
    },

    parseWebhook(rawBody, headers) {
      const signature = headers.get("x-razorpay-signature") ?? "";
      if (!signature || !safeEqualHex(hmac(cfg.webhookSecret, rawBody), signature)) {
        throw new AppError("FORBIDDEN", "Invalid webhook signature");
      }
      const body = JSON.parse(rawBody) as {
        event: string;
        created_at: number;
        payload: { subscription?: { entity: RzpSubscription }; payment?: { entity: RzpPayment } };
      };
      const kind = EVENT_MAP[body.event];
      const sub = body.payload.subscription?.entity;
      if (!kind || !sub) return [];

      const pay = body.payload.payment?.entity;
      return [
        {
          eventId: headers.get("x-razorpay-event-id") ?? `${body.event}:${sub.id}:${body.created_at}`,
          kind,
          providerSubscriptionId: sub.id,
          occurredAt: body.created_at ? new Date(body.created_at * 1000) : undefined,
          currentPeriodEnd: sub.current_end ? new Date(sub.current_end * 1000) : undefined,
          payment: pay
            ? { providerPaymentId: pay.id, amountPaise: pay.amount, status: pay.status === "captured" ? "CAPTURED" : "FAILED" }
            : undefined,
        },
      ];
    },

    verifyCheckoutSignature({ paymentId, subscriptionId, signature }) {
      return safeEqualHex(hmac(cfg.keySecret, `${paymentId}|${subscriptionId}`), signature);
    },
  };
}
