import { NextResponse } from "next/server";
import { payments } from "@/server/payments";
import { applyBillingEvents } from "@/server/services/billing";
import { isAppError } from "@/server/errors";

/**
 * Razorpay → us. Set this URL in the Razorpay dashboard (Settings → Webhooks)
 * with the subscription.* events enabled and the same secret as
 * RAZORPAY_WEBHOOK_SECRET.
 */
export async function POST(req: Request) {
  const provider = payments();
  if (provider.name !== "razorpay") return NextResponse.json({ error: "Razorpay not enabled" }, { status: 404 });

  const raw = await req.text();
  try {
    const events = provider.parseWebhook(raw, req.headers);
    await applyBillingEvents(provider.name, events);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (isAppError(err) && err.code === "FORBIDDEN") return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    console.error("[webhook] razorpay", err);
    // 500 makes Razorpay retry later, which is what we want for transient errors.
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
