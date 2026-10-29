import { env } from "@/server/env";
import { mockProvider } from "./mock";
import { createRazorpayProvider } from "./razorpay";
import type { PaymentProvider } from "./types";

let provider: PaymentProvider | undefined;

/** The configured provider. Everything else calls this, never a provider directly. */
export function payments(): PaymentProvider {
  if (!provider) {
    const e = env();
    provider =
      e.PAYMENT_PROVIDER === "razorpay"
        ? createRazorpayProvider({
            keyId: e.RAZORPAY_KEY_ID!,
            keySecret: e.RAZORPAY_KEY_SECRET!,
            webhookSecret: e.RAZORPAY_WEBHOOK_SECRET!,
            appName: e.APP_NAME,
          })
        : mockProvider;
  }
  return provider;
}

export type { BillingEvent, CheckoutInstructions, PaymentProvider } from "./types";
