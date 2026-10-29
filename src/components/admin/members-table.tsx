import Link from "next/link";
import { Table, Td } from "@/components/ui/primitives";
import { AccountStatusBadge } from "@/components/ui/status-badges";
import { formatDate, waLink } from "@/lib/format";
import type { listMembers } from "@/server/services/members";

type Row = Awaited<ReturnType<typeof listMembers>>[number];

export function MembersTable({ rows }: { rows: Row[] }) {
  return (
    <Table head={["Member", "Login ID", "WhatsApp", "Status", "Joined"]}>
      {rows.map((m) => (
        <tr key={m.id} className="hover:bg-ink-50">
          <Td>
            <Link href={`/admin/members/${m.id}`} className="font-medium text-ink-900 hover:text-brand-600">
              {m.fullName}
            </Link>
            <p className="text-xs text-ink-500">{m.email}</p>
          </Td>
          <Td className="font-mono text-xs text-ink-600">{m.loginId ?? "—"}</Td>
          <Td className="whitespace-nowrap">
            {m.phone && waLink(m.phone) ? (
              <a href={waLink(m.phone)!} target="_blank" rel="noopener noreferrer" className="hover:text-brand-600">
                {m.phone} ↗
              </a>
            ) : (
              "—"
            )}
          </Td>
          <Td>
            <AccountStatusBadge status={m.status} />
          </Td>
          <Td className="whitespace-nowrap text-ink-500">{formatDate(m.submittedAt ?? m.createdAt)}</Td>
        </tr>
      ))}
    </Table>
  );
}
