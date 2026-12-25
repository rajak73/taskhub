import Link from "next/link";
import { notFound } from "next/navigation";
import { getGuideImportPreview } from "@/server/services/catalog";
import { discardGuideAction, publishGuideAction } from "@/server/actions/admin";
import { loadOr404 } from "@/server/page";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Badge, Card, CardBody, CardHeader, PageHeader, Stat } from "@/components/ui/primitives";
import { Markdown } from "@/components/ui/markdown";
import { groupByChapter } from "@/lib/chapters";
import { formatDateTime } from "@/lib/format";
import { requireAdmin } from "@/server/auth/guards";

export const metadata = { title: "Guide preview" };

const CHANGE = {
  NEW: { label: "New", tone: "success" },
  UPDATE: { label: "Updated", tone: "warning" },
  SAME: { label: "No change", tone: "neutral" },
} as const;

export default async function GuidePreviewPage({ params }: { params: Promise<{ id: string; importId: string }> }) {
  await requireAdmin();
  const { id, importId } = await params;
  const preview = await loadOr404(getGuideImportPreview(importId));
  if (preview.project.id !== id) notFound();
  const { import: imp, project, tasks, removed } = preview;
  const isDraft = imp.status === "DRAFT";
  const counts = {
    NEW: tasks.filter((t) => t.change === "NEW").length,
    UPDATE: tasks.filter((t) => t.change === "UPDATE").length,
    SAME: tasks.filter((t) => t.change === "SAME").length,
  };

  return (
    <>
      <PageHeader
        breadcrumb={<Link href={`/admin/catalog/projects/${project.id}`} className="hover:text-ink-900">← {project.platform.name} / {project.name}</Link>}
        title="Check before publishing 👀"
        description={`Parsed by ${imp.engine === "claude" ? "Claude Opus 5.5" : "the heading parser"} · ${formatDateTime(imp.createdAt)}`}
        actions={
          isDraft && (
            <>
              <ActionForm action={discardGuideAction} showMessage={false}>
                <input type="hidden" name="importId" value={imp.id} />
                <SubmitButton variant="ghost" pendingText="…">Discard</SubmitButton>
              </ActionForm>
              <ActionForm action={publishGuideAction}>
                <input type="hidden" name="importId" value={imp.id} />
                <SubmitButton pendingText="Publishing…">🚀 Publish {tasks.length} tasks</SubmitButton>
              </ActionForm>
            </>
          )
        }
      />

      {!isDraft && (
        <Alert tone="info" className="mb-6">
          This import was already {imp.status === "PUBLISHED" ? "published" : "discarded"}.
        </Alert>
      )}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Tasks in guide" value={tasks.length} />
        <Stat label="New" value={counts.NEW} />
        <Stat label="Updated" value={counts.UPDATE} hint="Progress is kept" />
        <Stat label="Will be hidden" value={removed.length} hint="Not in this guide any more" />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          {groupByChapter(tasks).map((ch) => (
            <Card key={ch.key}>
              <CardHeader title={ch.title ?? "Tasks"} description={`${ch.tasks.length} task${ch.tasks.length === 1 ? "" : "s"}`} />
              <ol className="divide-y divide-ink-100">
                {ch.tasks.map((t) => (
                  <li key={`${t.position}-${t.sourceKey}`} className="px-5 py-3">
                    <details>
                      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2">
                        <span className="w-14 text-sm font-semibold tabular-nums text-ink-500">Task {t.position}</span>
                        <span className="font-medium text-ink-900">{t.title}</span>
                        <Badge tone={CHANGE[t.change].tone}>{CHANGE[t.change].label}</Badge>
                        {t.previousTitle && <span className="text-xs text-ink-500">was “{t.previousTitle}”</span>}
                      </summary>
                      <p className="mt-2 text-sm text-ink-600">{t.summary}</p>
                      {t.submissionHint && <p className="mt-1 text-xs text-ink-500">Submit: {t.submissionHint}</p>}
                      <div className="mt-3 max-h-96 overflow-y-auto rounded-lg border border-ink-100 bg-ink-50 p-4">
                        <Markdown>{t.content}</Markdown>
                      </div>
                    </details>
                  </li>
                ))}
              </ol>
            </Card>
          ))}
        </div>

        <div className="space-y-6">
          <Card className="h-fit">
            <CardHeader title="Will be hidden" />
            <CardBody>
              {removed.length === 0 ? (
                <p className="text-sm text-ink-500">Nothing — every current task is still in the guide.</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {removed.map((t) => (
                    <li key={t.id} className="text-ink-700">
                      <span className="tabular-nums text-ink-400">#{t.position}</span> {t.title}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-ink-500">Hidden tasks keep members&apos; progress and come back if a later guide includes them again.</p>
            </CardBody>
          </Card>
          <Card className="h-fit">
            <CardHeader title="Tip" />
            <CardBody>
              <p className="text-sm text-ink-600">Click any task to read its full guide. Something wrong? Discard, fix the .md file and import again.</p>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
