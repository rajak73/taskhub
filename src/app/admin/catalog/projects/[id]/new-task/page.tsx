import Link from "next/link";
import { adminGetProject } from "@/server/services/catalog";
import { loadOr404 } from "@/server/page";
import { Card, CardBody, PageHeader } from "@/components/ui/primitives";
import { TaskForm } from "@/components/admin/catalog-forms";
import { requireAdmin } from "@/server/auth/guards";

export default async function NewTaskPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const project = await loadOr404(adminGetProject(id));
  return (
    <>
      <PageHeader
        breadcrumb={<Link href={`/admin/catalog/projects/${project.id}`} className="hover:text-ink-900">← {project.name}</Link>}
        title="New task"
        description={`It will be added as task ${project.tasks.length + 1}.`}
      />
      <Card className="max-w-3xl"><CardBody><TaskForm projectId={project.id} /></CardBody></Card>
    </>
  );
}
