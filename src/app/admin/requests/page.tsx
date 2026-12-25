import { listPlatformRequests } from "@/server/services/catalog";
import { updatePlatformRequestAction } from "@/server/actions/admin";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton, LinkButton } from "@/components/ui/button";
import { Badge, Card, EmptyState, PageHeader, Table, Td } from "@/components/ui/primitives";
import { formatDateTime, waLink } from "@/lib/format";
import { requireAdmin } from "@/server/auth/guards";

export const metadata = { title: "Platform requests" };

const TONE = { NEW: "warning", DONE: "success", DISMISSED: "neutral" } as const;

export default async function RequestsPage() {
  await requireAdmin();
  const rows = await listPlatformRequests();
  return (
    <>
      <PageHeader
        title="Platform requests"
        description="From the home page: “my platform isn't listed”. Add it in the Catalog, then mark it done."
        actions={<LinkButton href="/admin/catalog" variant="secondary">Open catalog</LinkButton>}
      />
      {rows.length === 0 ? (
        <EmptyState title="No requests yet" />
      ) : (
        <Card>
          <Table head={["Platform / project", "From", "When", "Status", ""]}>
            {rows.map((r) => {
              const wa = waLink(r.contact);
              return (
                <tr key={r.id}>
                  <Td>
                    <p className="font-medium text-ink-900">{r.platformName}</p>
                    {r.projectName && <p className="text-xs text-ink-500">{r.projectName}</p>}
                  </Td>
                  <Td>
                    <p>{r.contactName ?? "—"}</p>
                    {r.contact &&
                      (wa ? (
                        <a href={wa} target="_blank" rel="noopener noreferrer" className="text-xs text-brand-600 hover:underline">{r.contact} ↗</a>
                      ) : (
                        <p className="text-xs text-ink-500">{r.contact}</p>
                      ))}
                  </Td>
                  <Td className="whitespace-nowrap text-ink-500">{formatDateTime(r.createdAt)}</Td>
                  <Td><Badge tone={TONE[r.status as keyof typeof TONE] ?? "neutral"}>{r.status === "NEW" ? "New" : r.status === "DONE" ? "Added" : "Dismissed"}</Badge></Td>
                  <Td>
                    <div className="flex gap-1.5">
                      {r.status !== "DONE" && (
                        <ActionForm action={updatePlatformRequestAction} showMessage={false}>
                          <input type="hidden" name="requestId" value={r.id} />
                          <SubmitButton name="status" value="DONE" size="sm" pendingText="…">Mark added</SubmitButton>
                        </ActionForm>
                      )}
                      {r.status === "NEW" && (
                        <ActionForm action={updatePlatformRequestAction} showMessage={false}>
                          <input type="hidden" name="requestId" value={r.id} />
                          <SubmitButton name="status" value="DISMISSED" size="sm" variant="ghost" pendingText="…">Dismiss</SubmitButton>
                        </ActionForm>
                      )}
                    </div>
                  </Td>
                </tr>
              );
            })}
          </Table>
        </Card>
      )}
    </>
  );
}
