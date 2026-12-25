import Link from "next/link";
import { adminGetTask } from "@/server/services/catalog";
import { loadOr404 } from "@/server/page";
import { deleteTaskAction } from "@/server/actions/admin";
import { ActionForm } from "@/components/ui/action-form";
import { Input } from "@/components/ui/fields";
import { SubmitButton } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/primitives";
import { Markdown } from "@/components/ui/markdown";
import { TaskForm } from "@/components/admin/catalog-forms";
import { requireAdmin } from "@/server/auth/guards";

export default async function AdminTaskPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const task = await loadOr404(adminGetTask(id));

  return (
    <>
      <PageHeader
        breadcrumb={<Link href={`/admin/catalog/projects/${task.projectId}`} className="hover:text-ink-900">← {task.project.platform.name} / {task.project.name}</Link>}
        title={`${task.position}. ${task.title}`}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card><CardBody><TaskForm projectId={task.projectId} task={task} /></CardBody></Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Preview" description="How members see the guide (after saving)." />
            <CardBody><Markdown>{task.content}</Markdown></CardBody>
          </Card>
          <Card>
            <CardHeader title="Delete task" description="Removes the task and all members' progress on it. Later tasks move up." />
            <CardBody>
              <ActionForm action={deleteTaskAction} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="taskId" value={task.id} />
                <Input name="confirm" label='Type "DELETE" to confirm' autoComplete="off" />
                <SubmitButton variant="danger" pendingText="Deleting…">Delete</SubmitButton>
              </ActionForm>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
