import Link from "next/link";
import { securityOverview } from "@/server/services/devices";
import { unbanDeviceAction } from "@/server/actions/admin";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/button";
import { Card, CardBody, CardHeader, EmptyState, PageHeader, Table, Td } from "@/components/ui/primitives";
import { LoginOutcomeBadge } from "@/components/admin/login-outcome-badge";
import { formatDateTime } from "@/lib/format";
import { requireAdmin } from "@/server/auth/guards";

export const metadata = { title: "Security" };

export default async function SecurityPage() {
  await requireAdmin();
  const { locked, banned, events } = await securityOverview();
  return (
    <>
      <PageHeader title="🔒 Security" description="Device locks, banned devices and suspicious logins. One account ↔ one device." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title={`Locked accounts (${locked.length})`} description="A second device was detected. Open the member and allow the right device." />
          {locked.length === 0 ? (
            <CardBody><p className="text-sm text-ink-500">No locked accounts. 🎉</p></CardBody>
          ) : (
            <ul className="divide-y divide-ink-100">
              {locked.map((m) => (
                <li key={m.id}>
                  <Link href={`/admin/members/${m.id}`} className="block px-5 py-3 hover:bg-ink-50">
                    <p className="font-medium text-ink-900">{m.fullName}</p>
                    <p className="text-xs text-ink-500">{m.statusReason}</p>
                    <p className="text-xs text-ink-400">{formatDateTime(m.updatedAt)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title={`Banned devices (${banned.length})`} description="Any account that logs in from these is suspended; sign-ups are refused." />
          {banned.length === 0 ? (
            <CardBody><p className="text-sm text-ink-500">No banned devices.</p></CardBody>
          ) : (
            <ul className="divide-y divide-ink-100">
              {banned.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <p className="font-medium text-ink-900">💻 {d.label ?? "Unknown device"}</p>
                    <p className="text-xs text-ink-500">
                      {d.banReason} · banned {formatDateTime(d.bannedAt)} · IP {d.lastIp ?? "—"}
                    </p>
                  </div>
                  <ActionForm action={unbanDeviceAction} showMessage={false} confirm="Unban this device?">
                    <input type="hidden" name="deviceId" value={d.id} />
                    <SubmitButton size="sm" variant="secondary" pendingText="…">Unban</SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Recent security events" description="Wrong passwords, new devices, blocked and banned devices." />
        {events.length === 0 ? (
          <CardBody><EmptyState title="Nothing suspicious yet" /></CardBody>
        ) : (
          <Table head={["When", "Event", "Account", "Device", "IP"]}>
            {events.map((e) => (
              <tr key={e.id}>
                <Td className="whitespace-nowrap text-ink-600">{formatDateTime(e.createdAt)}</Td>
                <Td><LoginOutcomeBadge outcome={e.outcome} /></Td>
                <Td>
                  {e.userId ? (
                    <Link href={`/admin/members/${e.userId}`} className="font-medium hover:text-brand-600">{e.userName}</Link>
                  ) : (
                    <span className="text-ink-500">{e.identifier ?? "—"}</span>
                  )}
                </Td>
                <Td className="text-ink-600">{e.deviceLabel ?? "—"}</Td>
                <Td className="font-mono text-xs text-ink-600">{e.ip ?? "—"}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
