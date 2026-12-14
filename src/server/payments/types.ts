/**
 * Provider-agnostic billing contract. The rest of the app only knows these
 * types; adding a new provider (Stripe, Cashfree…) means writing one new
 * file that implements `PaymentProvider` — nothing else changes.
 */

export type CheckoutInstructions =
  | { type: "razorpay"; keyId: string; subscriptionId: string; name: string; description: string; prefill: { email: string; name: string } }
  | { type: "mock"; subscriptionId: string };

/** Normalised event every provider's webhook is translated into. */
export type BillingEvent = {
  /** Unique per event, used for idempotency. */
  eventId: string;
  kind: "activated" | "charged" | "past_due" | "halted" | "cancelled" | "completed";
  providerSubscriptionId: string;
  /** When the provider says the event happened (Razorpay `created_at`). */
  occurredAt?: Date;
  currentPeriodEnd?: Date;
  payment?: {
    providerPaymentId: string;
    amountPaise: number;
    status: "CAPTURED" | "FAILED";
  };
};

export interface PaymentProvider {
  readonly name: "razorpay" | "mock";

  createSubscription(input: {
    providerPlanId: string | null;
    intervalMonths: number;
    user: { id: string; email: string; fullName: string };
  }): Promise<{ providerSubscriptionId: string }>;

  checkoutFor(input: {
    providerSubscriptionId: string;
    planName: string;
    planDescription: string;
    user: { email: string; fullName: string };
  }): CheckoutInstructions;

  cancelSubscription(providerSubscriptionId: string): Promise<void>;

  /** Validates the webhook signature and returns normalised events (empty if the event is irrelevant). */
  parseWebhook(rawBody: string, headers: Headers): BillingEvent[];

  /** Validates the client-side success callback (Razorpay checkout handler). */
  verifyCheckoutSignature?(input: { paymentId: string; subscriptionId: string; signature: string }): boolean;
}
