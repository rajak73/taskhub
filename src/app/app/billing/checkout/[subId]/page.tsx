import Link from "next/link";
import { redirect } from "next/navigation";
import { requireApprovedMember } from "@/server/auth/guards";
import { getCheckout } from "@/server/services/billing";
import { loadOr404 } from "@/server/page";
import { mockPaymentAction } from "@/server/actions/member";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Card, CardBody, PageHeader } from "@/components/ui/primitives";
import { formatRupees } from "@/lib/format";
import { RazorpayCheckout } from "./razorpay-checkout";

export const metadata = { title: "Checkout" };

export default async function CheckoutPage({ params }: { params: Promise<{ subId: string }> }) {
  const { subId } = await params;
  const user = await requireApprovedMember();
  const { instructions, plan, status } = await loadOr404(getCheckout(user, decodeURIComponent(subId)));
  if (status === "ACTIVE") redirect("/app/billing?paid=1");

  return (
    <>
      <PageHeader breadcrumb={<Link href="/app/billing" className="hover:text-ink-900">← Subscription</Link>} title="Checkout" />
      <Card className="max-w-lg">
        <CardBody className="space-y-5">
          <div>
            <p className="text-sm text-ink-500">You are subscribing to</p>
            <p className="text-lg font-semibold text-ink-900">{plan.name}</p>
            <p className="text-2xl font-semibold text-ink-900">
              {formatRupees(plan.amountPaise)}
              <span className="text-sm font-normal text-ink-500"> / {plan.intervalMonths === 1 ? "month" : `${plan.intervalMonths} months`}</span>
            </p>
            <p className="mt-1 text-sm text-ink-600">Renews automatically. Cancel anytime from the Subscription page.</p>
          </div>

          {instructions.type === "razorpay" ? (
            <RazorpayCheckout options={instructions} />
          ) : (
            <>
              <Alert tone="warning">
                Test mode: no real payment is taken. Use the buttons below to simulate what the payment gateway would report.
              </Alert>
              <div className="flex flex-wrap gap-2">
                <ActionForm action={mockPaymentAction}>
                  <input type="hidden" name="subscriptionId" value={instructions.subscriptionId} />
                  <input type="hidden" name="outcome" value="success" />
                  <SubmitButton pendingText="Processing…">Simulate successful payment</SubmitButton>
                </ActionForm>
                <ActionForm action={mockPaymentAction}>
                  <input type="hidden" name="subscriptionId" value={instructions.subscriptionId} />
                  <input type="hidden" name="outcome" value="failure" />
                  <SubmitButton variant="secondary" pendingText="Processing…">Simulate failure</SubmitButton>
                </ActionForm>
              </div>
            </>
          )}
        </CardBody>
      </Card>
    </>
  );
}
