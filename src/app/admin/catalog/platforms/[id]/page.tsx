import Link from "next/link";
import { adminGetPlatform } from "@/server/services/catalog";
import { loadOr404 } from "@/server/page";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, Table, Td } from "@/components/ui/primitives";
import { DeleteCatalogForm, PlatformForm, ProjectForm } from "@/components/admin/catalog-forms";
import { ProjectStatusBadge } from "@/components/ui/status-badges";
import { requireAdmin } from "@/server/auth/guards";

export default async function AdminPlatformPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const platform = await loadOr404(adminGetPlatform(id));

  return (
    <>
      <PageHeader breadcrumb={<Link href="/admin/catalog" className="hover:text-ink-900">← Catalog</Link>} title={platform.name} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Projects" />
            {platform.projects.length === 0 ? (
              <CardBody><EmptyState title="No projects yet" description="Add one with the form on the right." /></CardBody>
            ) : (
              <Table head={["Project", "Tasks", "Status"]}>
                {platform.projects.map((p) => (
                  <tr key={p.id} className="hover:bg-ink-50">
                    <Td>
                      <Link href={`/admin/catalog/projects/${p.id}`} className="font-medium hover:text-brand-600">{p.name}</Link>
                      <p className="line-clamp-1 text-xs text-ink-500">{p.description}</p>
                    </Td>
                    <Td className="tabular-nums">{p.taskCount}</Td>
                    <Td><div className="flex flex-wrap gap-1.5"><ProjectStatusBadge status={p.status} />{p.isActive ? <Badge tone="success">Visible</Badge> : <Badge>Hidden</Badge>}</div></Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
          <Card>
            <CardHeader title="Platform details" />
            <CardBody><PlatformForm platform={platform} /></CardBody>
          </Card>
          <Card>
            <CardHeader title="Danger zone" />
            <CardBody><DeleteCatalogForm kind="platform" id={platform.id} name={platform.name} /></CardBody>
          </Card>
        </div>
        <Card className="h-fit">
          <CardHeader title="New project" />
          <CardBody><ProjectForm platformId={platform.id} /></CardBody>
        </Card>
      </div>
    </>
  );
}
