import Link from "next/link";
import { requireApprovedMember } from "@/server/auth/guards";
import { getProjectForMember } from "@/server/services/catalog";
import { listActivePlans } from "@/server/services/billing";
import { loadOr404 } from "@/server/page";
import { enrollAction } from "@/server/actions/member";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton, LinkButton } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Badge, Card, EmptyState, PageHeader, ProgressBar } from "@/components/ui/primitives";
import { ProgressBadge, ProjectStatusBadge } from "@/components/ui/status-badges";
import { groupByChapter } from "@/lib/chapters";
import { pricingLabel } from "@/lib/format";

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const user = await requireApprovedMember();
  const [{ project, tasks, enrolled, hasPaidAccess, paymentsEnabled }, [plan]] = await Promise.all([
    loadOr404(getProjectForMember(projectId, user.id)),
    listActivePlans(),
  ]);
  const anyLocked = tasks.some((t) => !t.access.allowed);
  const done = tasks.filter((t) => t.progress === "COMPLETED").length;
  const current = tasks.find((t) => t.progress && t.progress !== "COMPLETED") ?? tasks.find((t) => !t.progress && t.access.allowed);

  return (
    <>
      <PageHeader
        breadcrumb={
          <Link href={`/app/platforms/${project.platform.slug}`} className="hover:text-ink-900">
            ← {project.platform.name}
          </Link>
        }
        title={
          <span className="flex flex-wrap items-center gap-2">
            {project.name} <ProjectStatusBadge status={project.status} />
            {!hasPaidAccess && <Badge tone="brand">{pricingLabel(paymentsEnabled, plan)}</Badge>}
          </span>
        }
        description={project.description}
        actions={
          enrolled ? (
            <Badge tone="brand">Joined</Badge>
          ) : (
            <ActionForm action={enrollAction}>
              <input type="hidden" name="projectId" value={project.id} />
              <SubmitButton pendingText="Joining…">Join this project</SubmitButton>
            </ActionForm>
          )
        }
      />

      {paymentsEnabled && anyLocked && !hasPaidAccess && (
        <Alert tone="info" className="mb-6">
          Task 1 is free. Subscribe to unlock the remaining tasks, or ask the support team if you need access.{" "}
          <Link href="/app/billing" className="font-medium underline">
            See plans
          </Link>
        </Alert>
      )}

      {tasks.length > 0 && (
        <Card className="mb-6 flex flex-wrap items-center gap-4 px-5 py-4">
          <ProgressBar value={done} max={tasks.length} className="min-w-48 flex-1" />
          {current && (
            <LinkButton href={`/app/tasks/${current.id}`} size="sm">
              {current.progress ? "Continue" : "Start"}: Task {current.position} →
            </LinkButton>
          )}
        </Card>
      )}

      {tasks.length === 0 ? (
        <EmptyState title="No tasks yet" description="Task guides for this project will appear here soon." />
      ) : (
        <div className="space-y-6">
          {groupByChapter(tasks).map((ch) => (
            <Card key={ch.key}>
              {ch.title && (
                <div className="flex items-center justify-between gap-3 border-b border-ink-100 px-5 py-3">
                  <h2 className="font-semibold text-ink-900">{ch.title}</h2>
                  <span className="text-xs tabular-nums text-ink-500">
                    {ch.tasks.filter((t) => t.progress === "COMPLETED").length}/{ch.tasks.length} done
                  </span>
                </div>
              )}
              <ol className="divide-y divide-ink-100">
                {ch.tasks.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink-100 text-sm font-semibold text-ink-700 tabular-nums">
                      {t.position}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-ink-900">{t.title}</p>
                        {paymentsEnabled && t.access.allowed && t.access.reason === "FREE" && <Badge tone="success">Free</Badge>}
                        {t.access.allowed && t.access.reason === "GRANT" && <Badge tone="info">Unlocked by admin</Badge>}
                        {!t.access.allowed && <Badge>🔒 Locked</Badge>}
                        {t.progress && <ProgressBadge status={t.progress} />}
                      </div>
                      <p className="mt-0.5 text-sm text-ink-600">{t.summary}</p>
                    </div>
                    <LinkButton href={`/app/tasks/${t.id}`} variant={t.access.allowed ? "primary" : "secondary"} size="sm">
                      {t.access.allowed ? (t.progress ? "Continue" : "Open") : "View"}
                    </LinkButton>
                  </li>
                ))}
              </ol>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
