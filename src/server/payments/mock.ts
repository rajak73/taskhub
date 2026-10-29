import { createId } from "@/lib/ids";
import type { PaymentProvider } from "./types";

/**
 * Development-only provider. No real money: the mock checkout page lets you
 * simulate success or failure, which runs through the exact same billing
 * code path as real Razorpay webhooks. Blocked in production by env checks.
 */
export const mockProvider: PaymentProvider = {
  name: "mock",
  async createSubscription() {
    return { providerSubscriptionId: `mock_sub_${createId()}` };
  },
  checkoutFor({ providerSubscriptionId }) {
    return { type: "mock", subscriptionId: providerSubscriptionId };
  },
  async cancelSubscription() {},
  parseWebhook() {
    return [];
  },
};
