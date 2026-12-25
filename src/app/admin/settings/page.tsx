import { getSettings } from "@/server/services/settings";
import { saveSettingsAction } from "@/server/actions/admin";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Input } from "@/components/ui/fields";
import { SubmitButton } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/primitives";
import { requireAdmin } from "@/server/auth/guards";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireAdmin();
  const s = await getSettings();
  return (
    <>
      <PageHeader title="Settings" />
      <Card className="max-w-2xl">
        <CardHeader title="General" />
        <CardBody>
          <ActionForm action={saveSettingsAction} className="space-y-5">
            <Checkbox
              name="paymentsEnabled"
              label="Payments ON"
              hint="OFF (recommended for now): every task is open and prices show as “Free”. ON: per-task prices show and locked tasks need a subscription."
              defaultChecked={s.paymentsEnabled}
            />
            <Input
              name="acceptanceRate"
              label="Acceptance rate (home page)"
              defaultValue={s.acceptanceRate}
              hint="Shown on the home page, e.g. 80%+. Keep it true to your real results."
              wrapperClassName="max-w-xs"
            />
            <Input
              name="supportWhatsapp"
              label="Support WhatsApp number"
              defaultValue={s.supportWhatsapp}
              placeholder="919876543210"
              hint="With country code. Adds a “WhatsApp us” button on the home page."
              wrapperClassName="max-w-xs"
            />
            <SubmitButton>Save settings</SubmitButton>
          </ActionForm>
        </CardBody>
      </Card>
    </>
  );
}
