import Link from "next/link";
import { requireApprovedMember } from "@/server/auth/guards";
import { getTaskForMember } from "@/server/services/progress";
import { loadOr404 } from "@/server/page";
import { startTaskAction, submitTaskAction } from "@/server/actions/member";
import { ActionForm } from "@/components/ui/action-form";
import { Textarea } from "@/components/ui/fields";
import { LinkButton, SubmitButton } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Badge, Card, CardBody, CardHeader, PageHeader } from "@/components/ui/primitives";
import { ProgressBadge } from "@/components/ui/status-badges";
import { Markdown } from "@/components/ui/markdown";
import { formatDateTime } from "@/lib/format";
import { Celebrate } from "@/components/shared/confetti";

const CHEERS = {
  started: { title: "Let's go! 🚀 +10 XP", text: "Task shuru ho gaya. Guide follow karo aur kaam submit karo." },
  submitted: { title: "Submitted! 🎉 +40 XP", text: "Badhiya kaam! Review hote hi +100 XP aur milenge." },
} as const;

export default async function TaskPage({
  params,
  searchParams,
}: {
  params: Promise<{ taskId: string }>;
  searchParams: Promise<{ yay?: string }>;
}) {
  const { taskId } = await params;
  const { yay } = await searchParams;
  const cheer = yay === "started" || yay === "submitted" ? CHEERS[yay] : null;
  const user = await requireApprovedMember();
  const { task, access, progress, prev, next } = await loadOr404(getTaskForMember(user.id, taskId));
  const project = task.project;

  const header = (
    <PageHeader
      breadcrumb={
        <Link href={`/app/projects/${project.id}`} className="hover:text-ink-900">
          ← {project.platform.name} / {project.name}
          {task.chapter && <span className="text-ink-400"> / {task.chapter}</span>}
        </Link>
      }
      title={`${task.position}. ${task.title}`}
      description={task.summary}
      actions={progress && <ProgressBadge status={progress.status} />}
    />
  );

  if (!access.allowed) {
    return (
      <>
        {header}
        <Card className="mx-auto max-w-xl text-center">
          <CardBody className="py-10">
            <p className="text-3xl">🔒</p>
            <h2 className="mt-3 text-lg font-semibold text-ink-900">This task is locked</h2>
            <p className="mt-2 text-sm text-ink-600">
              The first task of every project is free. Subscribe to unlock all tasks, or message the support team if you need access.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <LinkButton href="/app/billing">See plans</LinkButton>
              <LinkButton href="/app/messages" variant="secondary">
                Message support
              </LinkButton>
            </div>
          </CardBody>
        </Card>
      </>
    );
  }

  const canSubmit = !progress || progress.status === "IN_PROGRESS" || progress.status === "CHANGES_REQUESTED";

  return (
    <>
      {cheer && <Celebrate title={cheer.title} text={cheer.text} />}
      {header}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <CardHeader title="Guide" actions={access.reason === "GRANT" ? <Badge tone="info">Unlocked by admin</Badge> : undefined} />
          <CardBody>
            <Markdown>{task.content}</Markdown>
          </CardBody>
        </Card>

        <div className="space-y-6">
          {progress?.feedback && (
            <Alert tone={progress.status === "COMPLETED" ? "success" : "warning"}>
              <p className="font-medium">Feedback from review</p>
              <p className="mt-1 whitespace-pre-wrap">{progress.feedback}</p>
            </Alert>
          )}

          <Card>
            <CardHeader title="Your submission" />
            <CardBody>
              {!progress ? (
                <ActionForm action={startTaskAction}>
                  <input type="hidden" name="taskId" value={task.id} />
                  <p className="mb-4 text-sm text-ink-600">Start the task to track your progress and submit your work for review.</p>
                  <SubmitButton className="w-full" pendingText="Starting…">Start task</SubmitButton>
                </ActionForm>
              ) : canSubmit ? (
                <ActionForm action={submitTaskAction} className="space-y-3">
                  <input type="hidden" name="taskId" value={task.id} />
                  <Textarea
                    name="submission"
                    rows={6}
                    label="What did you do?"
                    hint={task.submissionHint ?? "Describe your work and add links (e.g. a doc or screenshot link)."}
                    defaultValue={progress.submission ?? ""}
                  />
                  <SubmitButton className="w-full" pendingText="Submitting…">
                    {progress.status === "CHANGES_REQUESTED" ? "Resubmit for review" : "Submit for review"}
                  </SubmitButton>
                </ActionForm>
              ) : (
                <div className="space-y-2 text-sm">
                  <p className="text-ink-600">
                    {progress.status === "COMPLETED" ? "Completed — nice work." : "Submitted. Waiting for review."}
                  </p>
                  <p className="text-xs text-ink-500">Submitted {formatDateTime(progress.submittedAt)}</p>
                  {progress.submission && <p className="whitespace-pre-wrap rounded-lg bg-ink-50 p-3 text-ink-800">{progress.submission}</p>}
                </div>
              )}
            </CardBody>
          </Card>

          <div className="flex justify-between gap-2">
            {prev ? (
              <LinkButton href={`/app/tasks/${prev.id}`} variant="ghost" size="sm">
                ← Previous
              </LinkButton>
            ) : (
              <span />
            )}
            {next && (
              <LinkButton href={`/app/tasks/${next.id}`} variant="ghost" size="sm">
                Next →
              </LinkButton>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
