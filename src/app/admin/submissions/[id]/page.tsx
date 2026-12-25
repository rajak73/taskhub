import Link from "next/link";
import { getSubmission } from "@/server/services/progress";
import { loadOr404 } from "@/server/page";
import { reviewSubmissionAction } from "@/server/actions/admin";
import { ActionForm } from "@/components/ui/action-form";
import { Textarea } from "@/components/ui/fields";
import { SubmitButton } from "@/components/ui/button";
import { Card, CardBody, CardHeader, DetailList, PageHeader } from "@/components/ui/primitives";
import { ProgressBadge } from "@/components/ui/status-badges";
import { Markdown } from "@/components/ui/markdown";
import { formatDateTime } from "@/lib/format";
import { requireAdmin } from "@/server/auth/guards";

export default async function SubmissionPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const s = await loadOr404(getSubmission(id));
  const { task } = s;

  return (
    <>
      <PageHeader
        breadcrumb={<Link href="/admin/submissions" className="hover:text-ink-900">← Submissions</Link>}
        title={`${task.position}. ${task.title}`}
        description={`${task.project.platform.name} / ${task.project.name}`}
        actions={<ProgressBadge status={s.status} />}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Member's submission" />
            <CardBody className="space-y-4">
              <DetailList
                items={[
                  { label: "Member", value: <Link href={`/admin/members/${s.user.id}`} className="text-brand-600 hover:underline">{s.user.fullName}</Link> },
                  { label: "Submitted", value: formatDateTime(s.submittedAt) },
                ]}
              />
              <p className="whitespace-pre-wrap rounded-lg bg-ink-50 p-4 text-sm text-ink-900">{s.submission ?? "—"}</p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Task guide (for reference)" />
            <CardBody><Markdown>{task.content}</Markdown></CardBody>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader title="Review" />
          <CardBody>
            {s.status === "SUBMITTED" ? (
              <ActionForm action={reviewSubmissionAction} className="space-y-3">
                <input type="hidden" name="progressId" value={s.id} />
                <Textarea name="feedback" rows={6} label="Feedback to member" hint="Required if you ask for changes. The member sees this." />
                <div className="flex flex-wrap gap-2">
                  <SubmitButton name="decision" value="COMPLETED" pendingText="Saving…">Approve</SubmitButton>
                  <SubmitButton name="decision" value="CHANGES_REQUESTED" variant="secondary" pendingText="Saving…">Ask for changes</SubmitButton>
                </div>
              </ActionForm>
            ) : (
              <div className="space-y-2 text-sm">
                <p>Reviewed {formatDateTime(s.reviewedAt)}</p>
                {s.feedback && <p className="whitespace-pre-wrap rounded-lg bg-ink-50 p-3">{s.feedback}</p>}
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
