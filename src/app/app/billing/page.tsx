import { requireApprovedMember } from "@/server/auth/guards";
import { getMemberBilling, listActivePlans } from "@/server/services/billing";
import { cancelSubscriptionAction, subscribeAction } from "@/server/actions/member";
import { ActionForm } from "@/components/ui/action-form";
import { LinkButton, SubmitButton } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Card, CardBody, CardHeader, DetailList, EmptyState, PageHeader, Table, Td } from "@/components/ui/primitives";
import { Badge } from "@/components/ui/primitives";
import { SubscriptionBadge } from "@/components/ui/status-badges";
import { formatDate, formatRupees } from "@/lib/format";

export const metadata = { title: "Subscription" };

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const user = await requireApprovedMember();
  const [{ current, pending, payments }, plans, sp] = await Promise.all([getMemberBilling(user.id), listActivePlans(), searchParams]);

  return (
    <>
      <PageHeader title="Subscription" description="Task 1 of every project is free. A subscription unlocks every other task." />
      {sp.paid && current && (
        <Alert tone="success" className="mb-6">
          Payment received — all tasks are unlocked.
        </Alert>
      )}

      {current ? (
        <Card className="mb-6">
          <CardHeader title={current.plan.name} actions={<SubscriptionBadge status={current.status} />} />
          <CardBody>
            <DetailList
              items={[
                { label: "Price", value: `${formatRupees(current.plan.amountPaise)} / ${current.plan.intervalMonths === 1 ? "month" : `${current.plan.intervalMonths} months`}` },
                { label: current.status === "CANCELLED" ? "Access until" : "Current period ends", value: formatDate(current.currentPeriodEnd) },
              ]}
            />
            {current.status === "PAST_DUE" && (
              <Alert tone="warning" className="mt-4">
                Your last renewal failed. Update your payment method on the payment app to avoid losing access.
              </Alert>
            )}
            {(current.status === "ACTIVE" || current.status === "PAST_DUE") && (
              <ActionForm action={cancelSubscriptionAction} className="mt-5" confirm="Cancel your subscription? You keep access until the end of this period.">
                <input type="hidden" name="subscriptionId" value={current.id} />
                <SubmitButton variant="secondary" size="sm" pendingText="Cancelling…">
                  Cancel subscription
                </SubmitButton>
              </ActionForm>
            )}
          </CardBody>
        </Card>
      ) : plans.length === 0 ? (
        <EmptyState title="No plans available" description="Plans will appear here once the admin team adds them." />
      ) : (
        <>
          {pending && (
            <Alert tone="info" className="mb-6">
              You started a checkout for {pending.plan.name}.{" "}
              <a href={`/app/billing/checkout/${encodeURIComponent(pending.providerSubscriptionId)}`} className="font-medium underline">
                Continue payment
              </a>
            </Alert>
          )}
          <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <Card key={plan.id} className="flex flex-col">
                <CardBody className="flex flex-1 flex-col">
                  <h2 className="font-semibold text-ink-900">{plan.name}</h2>
                  <p className="mt-2 text-3xl font-semibold text-ink-900">
                    {formatRupees(plan.amountPaise)}
                    <span className="text-sm font-normal text-ink-500"> / {plan.intervalMonths === 1 ? "month" : `${plan.intervalMonths} months`}</span>
                  </p>
                  <p className="mt-2 flex-1 text-sm text-ink-600">{plan.description}</p>
                  <ActionForm action={subscribeAction} className="mt-5">
                    <input type="hidden" name="planId" value={plan.id} />
                    <SubmitButton className="w-full" pendingText="Preparing checkout…">
                      Subscribe
                    </SubmitButton>
                  </ActionForm>
                </CardBody>
              </Card>
            ))}
          </div>
        </>
      )}

      <Card>
        <CardHeader title="Payment history" />
        {payments.length === 0 ? (
          <CardBody>
            <p className="text-sm text-ink-500">No payments yet.</p>
          </CardBody>
        ) : (
          <Table head={["Date", "Amount", "Status"]}>
            {payments.map((p) => (
              <tr key={p.id}>
                <Td>{formatDate(p.createdAt)}</Td>
                <Td className="tabular-nums">{formatRupees(p.amountPaise)}</Td>
                <Td>
                  <Badge tone={p.status === "CAPTURED" ? "success" : p.status === "FAILED" ? "danger" : "neutral"}>
                    {p.status === "CAPTURED" ? "Paid" : p.status.toLowerCase()}
                  </Badge>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {!current && plans.length > 0 && (
        <p className="mt-6 text-sm text-ink-500">
          Can&apos;t pay right now? <LinkButton href="/app/messages" variant="ghost" size="sm">Message support</LinkButton>
        </p>
      )}
    </>
  );
}
