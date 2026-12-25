import Link from "next/link";
import { adminGetProject, adminListGuideImports } from "@/server/services/catalog";
import { isFreeTask } from "@/server/domain/access";
import { isClaudeConfigured } from "@/server/ai/claude-guide";
import { loadOr404 } from "@/server/page";
import { moveTaskAction } from "@/server/actions/admin";
import { ActionForm } from "@/components/ui/action-form";
import { LinkButton, SubmitButton } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, Table, Td } from "@/components/ui/primitives";
import { ProjectStatusBadge } from "@/components/ui/status-badges";
import { DeleteCatalogForm, ProjectForm } from "@/components/admin/catalog-forms";
import { Alert } from "@/components/ui/alert";
import { GuideImportForm } from "@/components/admin/guide-import-form";
import { groupByChapter } from "@/lib/chapters";
import { formatDateTime } from "@/lib/format";
import { getSettings } from "@/server/services/settings";
import { requireAdmin } from "@/server/auth/guards";

export default async function AdminProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ published?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const { published } = await searchParams;
  const [pubUpdated, pubAdded, pubRemoved] = (published ?? "").split("-").map(Number);
  const [project, imports, settings] = await Promise.all([loadOr404(adminGetProject(id)), adminListGuideImports(id), getSettings()]);
  const last = project.tasks.length;
  const chapters = groupByChapter(project.tasks);
  const draft = imports.find((i) => i.status === "DRAFT");

  return (
    <>
      <PageHeader
        breadcrumb={<Link href={`/admin/catalog/platforms/${project.platformId}`} className="hover:text-ink-900">← {project.platform.name}</Link>}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {project.name} <ProjectStatusBadge status={project.status} />
          </span>
        }
        description={project.guideUpdatedAt ? `Guide last imported ${formatDateTime(project.guideUpdatedAt)}` : "No guide imported yet."}
        actions={<LinkButton href={`/admin/catalog/projects/${project.id}/new-task`} variant="secondary">Add single task</LinkButton>}
      />
      {published && (
        <Alert tone="success" className="mb-6">
          🎉 Guide published: {pubUpdated || 0} updated, {pubAdded || 0} added, {pubRemoved || 0} hidden. Members see the new tasks now.
        </Alert>
      )}
      {draft && (
        <Alert tone="warning" className="mb-6">
          A parsed guide is waiting for your check.{" "}
          <Link href={`/admin/catalog/projects/${project.id}/imports/${draft.id}`} className="font-medium underline">
            Open preview →
          </Link>
        </Alert>
      )}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_28rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Tasks"
              description={settings.paymentsEnabled ? "Built from the guide. Order matters: task 1 is free for everyone." : "Built from the guide, in this order. Payments are off, so every task is open."}
            />
            {project.tasks.length === 0 ? (
              <CardBody>
                <EmptyState title="No tasks yet" description="Import the project's Markdown guide on the right, or add a single task." />
              </CardBody>
            ) : (
              chapters.map((ch) => (
                <div key={ch.key}>
                  {ch.title && <p className="border-b border-ink-100 bg-ink-50 px-5 py-2 text-xs font-semibold uppercase tracking-wide text-ink-600">{ch.title}</p>}
                  <ol className="divide-y divide-ink-100">
                    {ch.tasks.map((t) => (
                      <li key={t.id} className="flex items-center gap-3 px-5 py-3">
                        <span className="w-6 text-sm font-semibold tabular-nums text-ink-500">{t.position}</span>
                        <div className="min-w-0 flex-1">
                          <Link href={`/admin/catalog/tasks/${t.id}`} className="font-medium hover:text-brand-600">{t.title}</Link>
                          <div className="mt-0.5 flex flex-wrap gap-1.5">
                            {settings.paymentsEnabled && (isFreeTask(t) ? <Badge tone="success">Free</Badge> : <Badge>Paid</Badge>)}
                            {t.removedFromGuideAt ? (
                              <Badge tone="warning">Not in guide · hidden</Badge>
                            ) : (
                              !t.isPublished && <Badge tone="warning">Draft</Badge>
                            )}
                          </div>
                        </div>
                        <div className="flex gap-1">
                          {(["up", "down"] as const).map((dir) => (
                            <ActionForm key={dir} action={moveTaskAction} showMessage={false}>
                              <input type="hidden" name="taskId" value={t.id} />
                              <input type="hidden" name="direction" value={dir} />
                              <SubmitButton
                                variant="ghost"
                                size="sm"
                                aria-label={`Move ${dir}`}
                                disabled={(dir === "up" && t.position === 1) || (dir === "down" && t.position === last)}
                                pendingText="…"
                              >
                                {dir === "up" ? "↑" : "↓"}
                              </SubmitButton>
                            </ActionForm>
                          ))}
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              ))
            )}
          </Card>

          <Card>
            <CardHeader title="Import history" />
            {imports.length === 0 ? (
              <CardBody><p className="text-sm text-ink-500">Each guide import is listed here with what changed.</p></CardBody>
            ) : (
              <Table head={["When", "Status", "Changes"]}>
                {imports.map((i) => (
                  <tr key={i.id}>
                    <Td className="whitespace-nowrap">
                      {formatDateTime(i.createdAt)}
                      <p className="text-xs text-ink-500">{i.engine === "claude" ? "Claude" : "Headings"}</p>
                    </Td>
                    <Td>
                      {i.status === "DRAFT" ? (
                        <Link href={`/admin/catalog/projects/${project.id}/imports/${i.id}`} className="text-brand-600 hover:underline">Preview →</Link>
                      ) : (
                        <Badge tone={i.status === "PUBLISHED" ? "success" : "neutral"}>{i.status === "PUBLISHED" ? "Published" : "Discarded"}</Badge>
                      )}
                    </Td>
                    <Td className="text-xs tabular-nums text-ink-600">
                      +{i.added} new · {i.updated} updated · {i.removed} hidden
                    </Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="h-fit">
            <CardHeader title={project.guideMarkdown ? "Update guide" : "Import guide"} description="One .md file per project → topics → Task 1, 2, 3… You check a preview before anything changes." />
            <CardBody>
              <GuideImportForm projectId={project.id} initialMarkdown={project.guideMarkdown} claudeAvailable={isClaudeConfigured()} />
            </CardBody>
          </Card>
          <Card className="h-fit">
            <CardHeader title="Project details" />
            <CardBody><ProjectForm platformId={project.platformId} project={project} /></CardBody>
          </Card>
          <Card className="h-fit">
            <CardHeader title="Danger zone" />
            <CardBody><DeleteCatalogForm kind="project" id={project.id} name={project.name} /></CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
