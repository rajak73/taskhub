import { listMembers } from "@/server/services/members";
import { Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { MembersTable } from "@/components/admin/members-table";
import { requireAdmin } from "@/server/auth/guards";

export const metadata = { title: "Applicants" };

export default async function ApplicantsPage() {
  await requireAdmin();
  const rows = await listMembers({ status: "PENDING_REVIEW" });
  return (
    <>
      <PageHeader
        title="Applicants"
        description="New sign-ups. WhatsApp them, then open a person and press “Approve & create login” to send their login ID."
      />
      {rows.length === 0 ? <EmptyState title="No pending applicants" /> : <Card><MembersTable rows={rows} /></Card>}
    </>
  );
}
