import Link from "next/link";
import { ActionForm } from "@/components/ui/action-form";
import { Input } from "@/components/ui/fields";
import { SubmitButton } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Badge, Card, CardBody, CardHeader, Table, Td } from "@/components/ui/primitives";
import { DeviceAccessBadge } from "@/components/ui/status-badges";
import { allowDeviceAction, banDeviceAction, blockDeviceAction, unbanDeviceAction } from "@/server/actions/admin";
import type { listLoginEvents, listMemberDevices } from "@/server/services/devices";
import { formatDateTime } from "@/lib/format";
import { LoginOutcomeBadge } from "./login-outcome-badge";

type Devices = Awaited<ReturnType<typeof listMemberDevices>>;
type Events = Awaited<ReturnType<typeof listLoginEvents>>;

const DETAIL_LABELS: Record<string, string> = {
  screen: "Screen",
  timezone: "Timezone",
  languages: "Languages",
  platform: "Platform",
  cores: "CPU cores",
  memoryGb: "Memory (GB)",
  gpu: "GPU",
  touch: "Touch points",
};

/** Member page: every device the account used, with allow / block / ban, and the login history. */
export function DevicesCard({ memberId, locked, devices, events }: { memberId: string; locked: boolean; devices: Devices; events: Events }) {
  return (
    <Card>
      <CardHeader title="Devices & security" description="One account ↔ one device. A second device locks the account until you pick one." />
      <CardBody className="space-y-4">
        {locked && (
          <Alert tone="danger">
            <p className="font-medium">Account locked — another device was detected.</p>
            <p className="mt-0.5">Talk to the member, then press <strong>Allow this device</strong> on the one they should keep. All other devices get blocked.</p>
          </Alert>
        )}
        {devices.length === 0 ? (
          <p className="text-sm text-ink-500">No device yet — it&apos;s registered on the member&apos;s first login.</p>
        ) : (
          <ul className="space-y-3">
            {devices.map(({ link, device, otherAccounts }) => {
              const details = (device.details ?? {}) as Record<string, unknown>;
              return (
                <li key={link.id} className="rounded-xl border border-ink-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="flex flex-wrap items-center gap-2 font-medium text-ink-900">
                        💻 {device.label ?? "Unknown device"}
                        <DeviceAccessBadge status={link.status} />
                        {device.bannedAt && <Badge tone="danger">Banned</Badge>}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-500">
                        First seen {formatDateTime(device.firstSeenAt)} · last {formatDateTime(device.lastSeenAt)} · IP {device.lastIp ?? "—"}
                        {device.firstIp && device.firstIp !== device.lastIp ? ` (first ${device.firstIp})` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {link.status !== "ACTIVE" && !device.bannedAt && (
                        <ActionForm action={allowDeviceAction} showMessage={false} confirm="Allow this device and block all the member's other devices?">
                          <input type="hidden" name="memberId" value={memberId} />
                          <input type="hidden" name="deviceId" value={device.id} />
                          <SubmitButton size="sm" pendingText="…">Allow this device</SubmitButton>
                        </ActionForm>
                      )}
                      {link.status !== "BLOCKED" && (
                        <ActionForm action={blockDeviceAction} showMessage={false} confirm="Block this device for this member?">
                          <input type="hidden" name="memberId" value={memberId} />
                          <input type="hidden" name="deviceId" value={device.id} />
                          <SubmitButton size="sm" variant="secondary" pendingText="…">Block</SubmitButton>
                        </ActionForm>
                      )}
                      {device.bannedAt && (
                        <ActionForm action={unbanDeviceAction} showMessage={false}>
                          <input type="hidden" name="deviceId" value={device.id} />
                          <SubmitButton size="sm" variant="secondary" pendingText="…">Unban device</SubmitButton>
                        </ActionForm>
                      )}
                    </div>
                  </div>

                  {otherAccounts.length > 0 && (
                    <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      ⚠️ Also used by:{" "}
                      {otherAccounts.map((o, i) => (
                        <span key={o.userId}>
                          {i > 0 && ", "}
                          <Link href={`/admin/members/${o.userId}`} className="font-medium underline">{o.name}</Link>
                        </span>
                      ))}
                    </p>
                  )}

                  <details className="mt-2 text-xs">
                    <summary className="cursor-pointer text-ink-500 hover:text-ink-800">Device details</summary>
                    <dl className="mt-2 grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-ink-700">
                      {Object.entries(DETAIL_LABELS).map(([k, label]) =>
                        details[k] !== undefined && details[k] !== "" ? (
                          <div key={k} className="contents">
                            <dt className="text-ink-500">{label}</dt>
                            <dd className="break-words">{String(details[k])}</dd>
                          </div>
                        ) : null,
                      )}
                      <dt className="text-ink-500">Fingerprint</dt>
                      <dd className="font-mono">{device.fingerprint?.slice(0, 16) ?? "—"}…</dd>
                      <dt className="text-ink-500">Browser</dt>
                      <dd className="break-words">{device.userAgent ?? "—"}</dd>
                      {device.banReason && (
                        <>
                          <dt className="text-ink-500">Ban reason</dt>
                          <dd>{device.banReason}</dd>
                        </>
                      )}
                    </dl>
                  </details>

                  {!device.bannedAt && (
                    <details className="mt-2 text-xs">
                      <summary className="cursor-pointer font-medium text-rose-700 hover:text-rose-900">Ban this device…</summary>
                      <ActionForm action={banDeviceAction} confirm="Ban this device? Every member account on it is suspended and logged out." className="mt-2 flex flex-wrap items-end gap-2">
                        <input type="hidden" name="deviceId" value={device.id} />
                        <Input name="reason" label="Reason" placeholder="e.g. account sharing" wrapperClassName="min-w-48 flex-1" />
                        <SubmitButton size="sm" variant="danger" pendingText="Banning…">Ban device</SubmitButton>
                      </ActionForm>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <div>
          <p className="mb-2 text-sm font-medium text-ink-800">Login history</p>
          {events.length === 0 ? (
            <p className="text-sm text-ink-500">No logins yet.</p>
          ) : (
            <div className="rounded-lg border border-ink-100">
              <Table head={["When", "Result", "Device", "IP"]}>
                {events.map((e) => (
                  <tr key={e.id}>
                    <Td className="whitespace-nowrap text-ink-600">{formatDateTime(e.createdAt)}</Td>
                    <Td><LoginOutcomeBadge outcome={e.outcome} /></Td>
                    <Td className="text-ink-600">{e.deviceLabel ?? "—"}</Td>
                    <Td className="font-mono text-xs text-ink-600">{e.ip ?? "—"}</Td>
                  </tr>
                ))}
              </Table>
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
