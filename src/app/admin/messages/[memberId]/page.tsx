import Link from "next/link";
import { getMemberDetail } from "@/server/services/members";
import { getThreadMessages } from "@/server/services/messaging";
import { loadOr404 } from "@/server/page";
import { adminSendMessageAction } from "@/server/actions/admin";
import { PageHeader } from "@/components/ui/primitives";
import { AccountStatusBadge } from "@/components/ui/status-badges";
import { Chat } from "@/components/shared/chat";
import { requireAdmin } from "@/server/auth/guards";

export default async function AdminThreadPage({ params }: { params: Promise<{ memberId: string }> }) {
  await requireAdmin();
  const { memberId } = await params;
  const { member } = await loadOr404(getMemberDetail(memberId));
  const messages = await getThreadMessages(member.id, "admin");

  return (
    <>
      <PageHeader
        breadcrumb={<Link href="/admin/messages" className="hover:text-ink-900">← Messages</Link>}
        title={member.fullName}
        description={
          <span className="flex items-center gap-2">
            <AccountStatusBadge status={member.status} />
            <Link href={`/admin/members/${member.id}`} className="text-brand-600 hover:underline">View profile</Link>
          </span>
        }
      />
      <div className="max-w-3xl">
        <Chat
          messages={messages}
          mineIsAdmin
          action={adminSendMessageAction}
          hidden={{ memberId: member.id }}
          emptyText="No messages yet. Start the conversation."
        />
      </div>
    </>
  );
}
