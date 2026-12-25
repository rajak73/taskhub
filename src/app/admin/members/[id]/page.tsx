import Link from "next/link";
import { getMemberDetail } from "@/server/services/members";
import { listMemberProgress } from "@/server/services/progress";
import { adminListAllTasksForPicker } from "@/server/services/catalog";
import { allowedStatusChanges, isGrantActive, isSubscriptionEntitled } from "@/server/domain/access";
import { loadOr404 } from "@/server/page";
import {
  adminCancelSubscriptionAction,
  changeStatusAction,
  grantTaskAction,
  logContactAction,
  revokeGrantAction,
} from "@/server/actions/admin";
import { ActionForm } from "@/components/ui/action-form";
import { Input, Select, Textarea } from "@/components/ui/fields";
import { LinkButton, SubmitButton } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, DetailList, PageHeader, Table, Td } from "@/components/ui/primitives";
import { AccountStatusBadge, ProgressBadge, SubscriptionBadge } from "@/components/ui/status-badges";
import { formatDate, formatDateTime, humanize, waLink } from "@/lib/format";
import { contactChannelEnum } from "@/server/db/schema";
import { listLoginEvents, listMemberDevices } from "@/server/services/devices";
import { IssueLoginCard } from "@/components/admin/issue-login-card";
import { DevicesCard } from "@/components/admin/devices-card";
import { APP_NAME } from "@/lib/config";
import { getSettings } from "@/server/services/settings";
import { env } from "@/server/env";
import { requireAdmin } from "@/server/auth/guards";

const STATUS_BUTTON: Record<string, { label: string; variant: "primary" | "danger" | "secondary" }> = {
  APPROVED: { label: "Approve", variant: "primary" },
  REJECTED: { label: "Reject", variant: "danger" },
  SUSPENDED: { label: "Suspend", variant: "danger" },
  PENDING_REVIEW: { label: "Move back to review", variant: "secondary" },
};

export default async function MemberDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const [{ member, contacts, grants, subscriptions, interestedPlatforms }, progress, taskOptions, devices, loginEvents, settings] = await Promise.all([
    loadOr404(getMemberDetail(id)),
    listMemberProgress(id, { includeHidden: true }),
    adminListAllTasksForPicker(),
    listMemberDevices(id),
    listLoginEvents({ userId: id, limit: 15 }),
    getSettings(),
  ]);
  const p = member.profile;
  // Approving someone without a login happens through "Approve & create login" (Login card).
  const transitions = allowedStatusChanges(member.status).filter((to) => to !== "APPROVED" || Boolean(member.passwordHash));
  const paidTasks = taskOptions.filter((t) => !t.isFree && t.position !== 1);
  const whatsapp = member.whatsapp ?? p?.whatsapp ?? p?.phone ?? null;
  const wa = waLink(whatsapp);

  return (
    <>
      <PageHeader
        breadcrumb={<Link href="/admin/members" className="hover:text-ink-900">← Members</Link>}
        title={member.fullName}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <AccountStatusBadge status={member.status} />
            <span className="font-mono text-xs">{member.alias}</span>
            <span>· joined {formatDate(member.createdAt)}</span>
          </span>
        }
        actions={
          <>
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-brand-600 hover:underline">
                WhatsApp ↗
              </a>
            )}
            <LinkButton href={`/admin/messages/${member.id}`} variant="secondary" size="sm">
              Message
            </LinkButton>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Application" />
            <CardBody>
              {p ? (
                <DetailList
                  items={[
                    { label: "Email", value: member.email },
                    { label: "Mobile", value: p.phone },
                    { label: "WhatsApp", value: p.whatsapp ?? "Same as mobile" },
                    { label: "City", value: p.city },
                    { label: "Education", value: p.education },
                    { label: "Skills", value: <span className="flex flex-wrap gap-1">{p.skills.map((s) => <Badge key={s}>{s}</Badge>)}</span> },
                    { label: "Experience", value: <span className="whitespace-pre-wrap">{p.experience}</span> },
                    { label: "Interested in", value: interestedPlatforms.map((x) => x.name).join(", ") || "—" },
                    { label: "Hours / week", value: p.hoursPerWeek },
                    { label: "Heard via", value: p.howHeard },
                    { label: "Submitted", value: formatDateTime(p.submittedAt) },
                  ]}
                />
              ) : (
                <DetailList
                  items={[
                    { label: "Email", value: member.email },
                    {
                      label: "WhatsApp",
                      value: wa ? (
                        <a href={wa} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">{whatsapp} ↗</a>
                      ) : (
                        whatsapp
                      ),
                    },
                    { label: "Applied", value: formatDateTime(member.createdAt) },
                  ]}
                />
              )}
            </CardBody>
          </Card>

          <DevicesCard memberId={member.id} locked={member.status === "LOCKED"} devices={devices} events={loginEvents} />

          <Card>
            <CardHeader title="Task progress" />
            {progress.length === 0 ? (
              <CardBody><p className="text-sm text-ink-500">No tasks started.</p></CardBody>
            ) : (
              <Table head={["Task", "Status", "Updated"]}>
                {progress.map((row) => (
                  <tr key={row.progressId}>
                    <Td>
                      {row.status === "SUBMITTED" ? (
                        <Link href={`/admin/submissions/${row.progressId}`} className="font-medium hover:text-brand-600">
                          {row.taskPosition}. {row.taskTitle}
                        </Link>
                      ) : (
                        <span className="font-medium">{row.taskPosition}. {row.taskTitle}</span>
                      )}
                      <p className="text-xs text-ink-500">{row.platformName} / {row.projectName}</p>
                    </Td>
                    <Td><ProgressBadge status={row.status} /></Td>
                    <Td className="whitespace-nowrap text-ink-500">{formatDate(row.updatedAt)}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>

          {settings.paymentsEnabled && (
            <Card>
              <CardHeader title="Unlocked tasks (admin grants)" description="Give access to a paid task without a subscription." />
              <CardBody className="space-y-4">
                {member.status === "APPROVED" && paidTasks.length > 0 && (
                  <ActionForm action={grantTaskAction} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="memberId" value={member.id} />
                    <Select
                      name="taskId"
                      label="Task"
                      placeholder="Choose a task"
                      wrapperClassName="sm:col-span-2"
                      options={paidTasks.map((t) => ({ value: t.id, label: `${t.platformName} / ${t.projectName} / ${t.position}. ${t.title}` }))}
                    />
                    <Input name="reason" label="Reason" placeholder="e.g. scholarship, payment pending" />
                    <Input name="expiresAt" type="date" label="Expires (optional)" />
                    <div className="sm:col-span-2">
                      <SubmitButton size="sm" pendingText="Unlocking…">Unlock task</SubmitButton>
                    </div>
                  </ActionForm>
                )}
                {grants.length === 0 ? (
                  <p className="text-sm text-ink-500">No grants.</p>
                ) : (
                  <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100">
                    {grants.map((g) => {
                      const active = isGrantActive(g);
                      return (
                        <li key={g.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                          <div>
                            <p className="font-medium">{g.projectName} / {g.taskPosition}. {g.taskTitle}</p>
                            <p className="text-xs text-ink-500">
                              {g.reason ?? "No reason"} · {g.expiresAt ? `expires ${formatDate(g.expiresAt)}` : "no expiry"}
                            </p>
                          </div>
                          {active ? (
                            <ActionForm action={revokeGrantAction} showMessage={false}>
                              <input type="hidden" name="grantId" value={g.id} />
                              <SubmitButton variant="secondary" size="sm" pendingText="…">Revoke</SubmitButton>
                            </ActionForm>
                          ) : (
                            <Badge>{g.revokedAt ? "Revoked" : "Expired"}</Badge>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardBody>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Login" description="The member logs in with this ID. Send it on WhatsApp." />
            <CardBody>
              <IssueLoginCard
                memberId={member.id}
                loginId={member.loginId}
                hasPassword={Boolean(member.passwordHash)}
                mustChangePassword={member.mustChangePassword}
                appName={APP_NAME}
                loginUrl={`${env().APP_URL}/login`}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Account status" />
            <CardBody>
              {member.statusReason && (
                <p className="mb-3 text-sm text-ink-600"><span className="font-medium">Last reason:</span> {member.statusReason}</p>
              )}
              {transitions.length === 0 ? (
                <p className="text-sm text-ink-500">No status changes available.</p>
              ) : (
                <ActionForm action={changeStatusAction} className="space-y-3">
                  <input type="hidden" name="memberId" value={member.id} />
                  <Textarea name="reason" rows={2} label="Note / reason" hint="Required to reject or suspend. Shown to the member." />
                  <div className="flex flex-wrap gap-2">
                    {transitions.map((to) => (
                      <SubmitButton key={to} name="to" value={to} variant={STATUS_BUTTON[to]?.variant ?? "secondary"} size="sm" pendingText="Saving…">
                        {STATUS_BUTTON[to]?.label ?? humanize(to)}
                      </SubmitButton>
                    ))}
                  </div>
                </ActionForm>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Contact log" description="Calls, WhatsApp chats, emails." />
            <CardBody className="space-y-4">
              <ActionForm action={logContactAction} resetOnSuccess className="space-y-3">
                <input type="hidden" name="memberId" value={member.id} />
                <Select name="channel" label="Channel" options={contactChannelEnum.enumValues.map((c) => ({ value: c, label: humanize(c) }))} />
                <Textarea name="note" rows={3} label="Note" placeholder="What was discussed, next step…" />
                <SubmitButton size="sm" pendingText="Saving…">Add to log</SubmitButton>
              </ActionForm>
              <ul className="space-y-3">
                {contacts.map((c) => (
                  <li key={c.id} className="rounded-lg bg-ink-50 p-3 text-sm">
                    <p className="text-xs text-ink-500">
                      {humanize(c.channel)} · {formatDateTime(c.createdAt)} · {c.adminName}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-ink-800">{c.note}</p>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Subscriptions" />
            <CardBody>
              {subscriptions.length === 0 ? (
                <p className="text-sm text-ink-500">None.</p>
              ) : (
                <ul className="space-y-3">
                  {subscriptions.map((s) => (
                    <li key={s.id} className="rounded-lg border border-ink-100 p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{s.plan.name}</span>
                        <SubscriptionBadge status={s.status} />
                      </div>
                      <p className="mt-1 text-xs text-ink-500">
                        {s.provider} · period end {formatDate(s.currentPeriodEnd)} · {isSubscriptionEntitled(s) ? "has access" : "no access"}
                      </p>
                      {(s.status === "ACTIVE" || s.status === "PAST_DUE") && (
                        <ActionForm action={adminCancelSubscriptionAction} className="mt-2" confirm="Cancel this member's subscription?">
                          <input type="hidden" name="subscriptionId" value={s.id} />
                          <SubmitButton variant="secondary" size="sm" pendingText="…">Cancel</SubmitButton>
                        </ActionForm>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
