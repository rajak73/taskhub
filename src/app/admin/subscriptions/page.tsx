import Link from "next/link";
import { adminListSubscriptions } from "@/server/services/billing";
import { Card, EmptyState, PageHeader, Table, Td } from "@/components/ui/primitives";
import { SubscriptionBadge } from "@/components/ui/status-badges";
import { formatDate, formatRupees } from "@/lib/format";
import { requireAdmin } from "@/server/auth/guards";

export const metadata = { title: "Subscriptions" };

export default async function SubscriptionsPage() {
  await requireAdmin();
  const rows = await adminListSubscriptions();
  return (
    <>
      <PageHeader title="Subscriptions" description="All member subscriptions, newest first." />
      {rows.length === 0 ? (
        <EmptyState title="No subscriptions yet" />
      ) : (
        <Card>
          <Table head={["Member", "Plan", "Status", "Period end", "Started"]}>
            {rows.map((s) => (
              <tr key={s.id}>
                <Td>
                  <Link href={`/admin/members/${s.memberId}`} className="font-medium hover:text-brand-600">{s.memberName}</Link>
                  <p className="font-mono text-xs text-ink-500">{s.memberAlias}</p>
                </Td>
                <Td>{s.planName} · {formatRupees(s.amountPaise)}</Td>
                <Td><SubscriptionBadge status={s.status} /></Td>
                <Td className="whitespace-nowrap">{formatDate(s.currentPeriodEnd)}</Td>
                <Td className="whitespace-nowrap text-ink-500">{formatDate(s.createdAt)}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  );
}
