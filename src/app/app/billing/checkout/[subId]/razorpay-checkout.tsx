"use client";

import Script from "next/script";
import { startTransition, useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { confirmRazorpayAction } from "@/server/actions/member";
import type { CheckoutInstructions } from "@/server/payments/types";

type RazorpayOptions = Extract<CheckoutInstructions, { type: "razorpay" }>;

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open(): void; on(event: string, cb: (r: unknown) => void): void };
  }
}

/** Opens Razorpay's checkout popup (UPI, cards, netbanking) for a subscription. */
export function RazorpayCheckout({ options }: { options: RazorpayOptions }) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function pay() {
    if (!window.Razorpay) return;
    setError(null);
    const rzp = new window.Razorpay({
      key: options.keyId,
      subscription_id: options.subscriptionId,
      name: options.name,
      description: options.description,
      prefill: options.prefill,
      theme: { color: "#3a56e4" },
      handler: (res: Record<string, string>) => {
        setBusy(true);
        const fd = new FormData();
        for (const k of ["razorpay_payment_id", "razorpay_subscription_id", "razorpay_signature"]) fd.set(k, res[k] ?? "");
        startTransition(async () => {
          const result = await confirmRazorpayAction(null, fd);
          if (result && !result.ok) {
            setError(result.message ?? "Payment could not be verified. If money was deducted, it will reflect shortly.");
            setBusy(false);
          }
        });
      },
      modal: { ondismiss: () => setBusy(false) },
    });
    rzp.on("payment.failed", () => setError("Payment failed. You can try again with another method."));
    rzp.open();
  }

  return (
    <div className="space-y-3">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" onLoad={() => setReady(true)} />
      {error && <Alert tone="danger">{error}</Alert>}
      <Button onClick={pay} disabled={!ready || busy} className="w-full" size="lg">
        {busy ? "Confirming payment…" : ready ? "Pay with UPI / Card" : "Loading payment…"}
      </Button>
    </div>
  );
}
