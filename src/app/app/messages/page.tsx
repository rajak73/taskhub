import { requireApprovedMember } from "@/server/auth/guards";
import { getThreadMessages } from "@/server/services/messaging";
import { memberSendMessageAction } from "@/server/actions/member";
import { PageHeader } from "@/components/ui/primitives";
import { Chat } from "@/components/shared/chat";

export const metadata = { title: "Messages" };

export default async function MemberMessagesPage() {
  const user = await requireApprovedMember();
  const messages = await getThreadMessages(user.id, "member");
  return (
    <>
      <PageHeader title="Messages" description="Your private conversation with the support team. Only you and our team can see it." />
      <div className="max-w-3xl">
        <Chat messages={messages} mineIsAdmin={false} action={memberSendMessageAction} emptyText="No messages yet. Ask us anything about your tasks." />
      </div>
    </>
  );
}
