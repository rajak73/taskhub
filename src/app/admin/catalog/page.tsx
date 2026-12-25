import Link from "next/link";
import { adminListPlatforms } from "@/server/services/catalog";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, Table, Td } from "@/components/ui/primitives";
import { PlatformForm } from "@/components/admin/catalog-forms";
import { requireAdmin } from "@/server/auth/guards";

export const metadata = { title: "Catalog" };

export default async function CatalogPage() {
  await requireAdmin();
  const rows = await adminListPlatforms();
  return (
    <>
      <PageHeader title="Catalog" description="Platforms → Projects → Tasks. Members browse in this order." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <Card>
          <CardHeader title="Platforms" />
          {rows.length === 0 ? (
            <CardBody><EmptyState title="No platforms yet" description="Create the first one with the form." /></CardBody>
          ) : (
            <Table head={["Platform", "Projects", "Status"]}>
              {rows.map(({ platform, projectCount }) => (
                <tr key={platform.id} className="hover:bg-ink-50">
                  <Td>
                    <Link href={`/admin/catalog/platforms/${platform.id}`} className="font-medium hover:text-brand-600">{platform.name}</Link>
                    <p className="text-xs text-ink-500">/{platform.slug}</p>
                  </Td>
                  <Td className="tabular-nums">{projectCount}</Td>
                  <Td>{platform.isActive ? <Badge tone="success">Visible</Badge> : <Badge>Hidden</Badge>}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
        <Card className="h-fit">
          <CardHeader title="New platform" />
          <CardBody><PlatformForm /></CardBody>
        </Card>
      </div>
    </>
  );
}
