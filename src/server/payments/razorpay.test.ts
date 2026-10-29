import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createRazorpayProvider } from "./razorpay";

const rzp = createRazorpayProvider({ keyId: "rzp_test_x", keySecret: "key_secret", webhookSecret: "wh_secret", appName: "Test" });
const sign = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("hex");

describe("razorpay webhook parsing", () => {
  const body = JSON.stringify({
    event: "subscription.charged",
    created_at: 1761552000,
    payload: {
      subscription: { entity: { id: "sub_123", current_end: 1764230400 } },
      payment: { entity: { id: "pay_9", amount: 49900, status: "captured" } },
    },
  });

  it("accepts a correctly signed event and normalises it", () => {
    const headers = new Headers({ "x-razorpay-signature": sign("wh_secret", body), "x-razorpay-event-id": "evt_1" });
    const [ev] = rzp.parseWebhook(body, headers);
    expect(ev).toMatchObject({
      eventId: "evt_1",
      kind: "charged",
      providerSubscriptionId: "sub_123",
      payment: { providerPaymentId: "pay_9", amountPaise: 49900, status: "CAPTURED" },
    });
    expect(ev.currentPeriodEnd?.toISOString()).toBe(new Date(1764230400 * 1000).toISOString());
  });

  it("rejects a bad signature", () => {
    const headers = new Headers({ "x-razorpay-signature": sign("wrong", body) });
    expect(() => rzp.parseWebhook(body, headers)).toThrow(/signature/i);
  });

  it("ignores events it doesn't handle", () => {
    const other = JSON.stringify({ event: "order.paid", created_at: 1, payload: {} });
    const headers = new Headers({ "x-razorpay-signature": sign("wh_secret", other) });
    expect(rzp.parseWebhook(other, headers)).toEqual([]);
  });

  it("verifies checkout signatures", () => {
    const signature = sign("key_secret", "pay_9|sub_123");
    expect(rzp.verifyCheckoutSignature!({ paymentId: "pay_9", subscriptionId: "sub_123", signature })).toBe(true);
    expect(rzp.verifyCheckoutSignature!({ paymentId: "pay_9", subscriptionId: "sub_999", signature })).toBe(false);
  });
});
