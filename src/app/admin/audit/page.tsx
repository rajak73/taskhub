import { listAuditLog } from "@/server/services/members";
import { Card, PageHeader, Table, Td } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/format";
import { requireAdmin } from "@/server/auth/guards";

export const metadata = { title: "Audit log" };

export default async function AuditPage() {
  await requireAdmin();
  const rows = await listAuditLog();
  return (
    <>
      <PageHeader title="Audit log" description="Last 200 actions: who did what, and when." />
      <Card>
        <Table head={["When", "Who", "Action", "Target", "Details"]}>
          {rows.map((r) => (
            <tr key={r.id}>
              <Td className="whitespace-nowrap text-ink-500">{formatDateTime(r.createdAt)}</Td>
              <Td>{r.actorName ?? <span className="text-ink-400">system</span>}</Td>
              <Td className="font-mono text-xs">{r.action}</Td>
              <Td className="font-mono text-xs text-ink-500">{r.targetType ? `${r.targetType}:${r.targetId?.slice(-6)}` : "—"}</Td>
              <Td className="max-w-xs truncate font-mono text-xs text-ink-500">{r.meta ? JSON.stringify(r.meta) : ""}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  );
}
