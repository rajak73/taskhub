import Link from "next/link";
import { adminListThreads } from "@/server/services/messaging";
import { Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { requireAdmin } from "@/server/auth/guards";

export const metadata = { title: "Messages" };

export default async function AdminMessagesPage() {
  await requireAdmin();
  const threads = await adminListThreads();
  return (
    <>
      <PageHeader title="Messages" description="Each member has one private thread with the admin team. Members can't message each other." />
      {threads.length === 0 ? (
        <EmptyState title="No conversations yet" />
      ) : (
        <Card>
          <ul className="divide-y divide-ink-100">
            {threads.map((t) => (
              <li key={t.memberId}>
                <Link href={`/admin/messages/${t.memberId}`} className="flex items-center gap-4 px-5 py-3 hover:bg-ink-50">
                  <span className={cn("size-2 shrink-0 rounded-full", t.unread ? "bg-brand-600" : "bg-transparent")} aria-label={t.unread ? "Unread" : undefined} />
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm", t.unread ? "font-semibold text-ink-900" : "font-medium text-ink-800")}>
                      {t.memberName} <span className="font-mono text-xs font-normal text-ink-500">{t.memberAlias}</span>
                    </p>
                    <p className="truncate text-sm text-ink-500">{t.lastBody}</p>
                  </div>
                  <span className="whitespace-nowrap text-xs text-ink-500">{formatDateTime(t.lastMessageAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
