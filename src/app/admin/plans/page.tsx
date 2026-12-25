import { adminListPlans } from "@/server/services/billing";
import { savePlanAction } from "@/server/actions/admin";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Input } from "@/components/ui/fields";
import { SubmitButton } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Badge, Card, CardBody, CardHeader, PageHeader } from "@/components/ui/primitives";
import { formatRupees } from "@/lib/format";
import { env } from "@/server/env";
import type { Plan } from "@/server/db/schema";
import { requireAdmin } from "@/server/auth/guards";

export const metadata = { title: "Plans" };

function PlanForm({ plan }: { plan?: Plan }) {
  return (
    <ActionForm action={savePlanAction} className="space-y-4">
      {plan && <input type="hidden" name="id" value={plan.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input name="name" label="Name" defaultValue={plan?.name} placeholder="Monthly" required />
        <Input name="code" label="Code" defaultValue={plan?.code} placeholder="monthly" hint="Internal id, lowercase." required />
        <Input name="amountRupees" type="number" min={1} step="1" label="Price (₹)" defaultValue={plan ? plan.amountPaise / 100 : undefined} required />
        <Input name="intervalMonths" type="number" min={1} max={12} label="Billing every (months)" defaultValue={plan?.intervalMonths ?? 1} required />
      </div>
      <Input name="description" label="Description" defaultValue={plan?.description} placeholder="Unlocks every task in every project" required />
      <Input
        name="providerPlanId"
        label="Razorpay plan ID"
        defaultValue={plan?.providerPlanId ?? ""}
        placeholder="plan_XXXXXXXX"
        hint="Create the same plan in the Razorpay dashboard (Subscriptions → Plans) and paste its ID. Not needed in test mode."
      />
      <Checkbox name="isActive" label="Offered to members" defaultChecked={plan?.isActive ?? true} />
      <SubmitButton size="sm">{plan ? "Save plan" : "Create plan"}</SubmitButton>
    </ActionForm>
  );
}

export default async function PlansPage() {
  await requireAdmin();
  const plans = await adminListPlans();
  const provider = env().PAYMENT_PROVIDER;

  return (
    <>
      <PageHeader title="Plans" description="What members pay to unlock tasks beyond the free first one." />
      {provider === "mock" && (
        <Alert tone="warning" className="mb-6">
          Payments are in <strong>test mode</strong> (no real money). Set PAYMENT_PROVIDER=razorpay and the Razorpay keys to go live.
        </Alert>
      )}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {plans.map((plan) => (
          <Card key={plan.id}>
            <CardHeader
              title={`${plan.name} · ${formatRupees(plan.amountPaise)}`}
              actions={plan.isActive ? <Badge tone="success">Offered</Badge> : <Badge>Hidden</Badge>}
            />
            <CardBody><PlanForm plan={plan} /></CardBody>
          </Card>
        ))}
        <Card>
          <CardHeader title="New plan" />
          <CardBody><PlanForm /></CardBody>
        </Card>
      </div>
    </>
  );
}
