import Link from "next/link";
import { adminStats, listMembers } from "@/server/services/members";
import { listSubmissions } from "@/server/services/progress";
import { Card, CardBody, CardHeader, PageHeader, Stat, Table, Td } from "@/components/ui/primitives";
import { MembersTable } from "@/components/admin/members-table";
import { formatDateTime } from "@/lib/format";
import { getSettings } from "@/server/services/settings";
import { requireAdmin } from "@/server/auth/guards";

export const metadata = { title: "Admin" };

export default async function AdminHome() {
  await requireAdmin();
  const [stats, applicants, submissions, settings] = await Promise.all([
    adminStats(),
    listMembers({ status: "PENDING_REVIEW" }),
    listSubmissions("SUBMITTED"),
    getSettings(),
  ]);

  return (
    <>
      <PageHeader title="Overview" description="What needs your attention today." />
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="New sign-ups to call" value={stats.pendingReview} hint="WhatsApp them, then create their login" />
        <Stat label="Approved members" value={stats.approved} hint={`${stats.suspended} suspended`} />
        <Stat label="Submissions waiting" value={stats.submissionsWaiting} />
        {settings.paymentsEnabled ? (
          <Stat label="Active subscriptions" value={stats.activeSubscriptions} />
        ) : (
          <Stat label="Locked accounts (device)" value={stats.locked} hint={stats.locked ? "Open Security to resolve" : "All clear"} />
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="New applicants" actions={<Link href="/admin/applicants" className="text-sm text-brand-600">View all</Link>} />
          {applicants.length ? <MembersTable rows={applicants.slice(0, 6)} /> : <CardBody><p className="text-sm text-ink-500">No one is waiting.</p></CardBody>}
        </Card>
        <Card>
          <CardHeader title="Submissions to review" actions={<Link href="/admin/submissions" className="text-sm text-brand-600">View all</Link>} />
          {submissions.length ? (
            <Table head={["Task", "Member", "Submitted"]}>
              {submissions.slice(0, 6).map((s) => (
                <tr key={s.id}>
                  <Td>
                    <Link href={`/admin/submissions/${s.id}`} className="font-medium text-ink-900 hover:text-brand-600">
                      {s.taskPosition}. {s.taskTitle}
                    </Link>
                    <p className="text-xs text-ink-500">{s.platformName} / {s.projectName}</p>
                  </Td>
                  <Td>{s.memberName}</Td>
                  <Td className="whitespace-nowrap text-ink-500">{formatDateTime(s.submittedAt)}</Td>
                </tr>
              ))}
            </Table>
          ) : (
            <CardBody><p className="text-sm text-ink-500">Nothing to review.</p></CardBody>
          )}
        </Card>
      </div>
    </>
  );
}
