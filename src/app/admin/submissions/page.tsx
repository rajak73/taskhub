import Link from "next/link";
import { listSubmissions } from "@/server/services/progress";
import { progressStatusEnum, type ProgressStatus } from "@/server/db/schema";
import { Card, EmptyState, PageHeader, Table, Td } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { formatDateTime, humanize } from "@/lib/format";
import { requireAdmin } from "@/server/auth/guards";

export const metadata = { title: "Submissions" };

const TABS: ProgressStatus[] = ["SUBMITTED", "CHANGES_REQUESTED", "COMPLETED", "IN_PROGRESS"];

export default async function SubmissionsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const status = (progressStatusEnum.enumValues as readonly string[]).includes(sp.status ?? "") ? (sp.status as ProgressStatus) : "SUBMITTED";
  const rows = await listSubmissions(status);

  return (
    <>
      <PageHeader title="Submissions" description="Review members' work. Oldest first, so nobody waits too long." />
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((s) => (
          <Link
            key={s}
            href={`/admin/submissions?status=${s}`}
            className={cn("rounded-full px-3 py-1 text-sm", s === status ? "bg-ink-900 text-white" : "bg-white text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50")}
          >
            {s === "SUBMITTED" ? "Waiting for review" : humanize(s)}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <EmptyState title="Nothing here" />
      ) : (
        <Card>
          <Table head={["Task", "Member", status === "SUBMITTED" ? "Submitted" : "Updated", ""]}>
            {rows.map((s) => (
              <tr key={s.id}>
                <Td>
                  <p className="font-medium">{s.taskPosition}. {s.taskTitle}</p>
                  <p className="text-xs text-ink-500">{s.platformName} / {s.projectName}</p>
                </Td>
                <Td>
                  <Link href={`/admin/members/${s.memberId}`} className="hover:text-brand-600">{s.memberName}</Link>
                  <p className="font-mono text-xs text-ink-500">{s.memberAlias}</p>
                </Td>
                <Td className="whitespace-nowrap text-ink-500">{formatDateTime(status === "SUBMITTED" ? s.submittedAt : s.updatedAt)}</Td>
                <Td className="text-right">
                  <Link href={`/admin/submissions/${s.id}`} className="text-sm font-medium text-brand-600">
                    {status === "SUBMITTED" ? "Review →" : "Open →"}
                  </Link>
                </Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  );
}
