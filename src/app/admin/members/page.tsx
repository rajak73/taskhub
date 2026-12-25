import Link from "next/link";
import { listMembers } from "@/server/services/members";
import { accountStatusEnum, type AccountStatus } from "@/server/db/schema";
import { Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { MembersTable } from "@/components/admin/members-table";
import { cn } from "@/lib/cn";
import { humanize } from "@/lib/format";
import { requireAdmin } from "@/server/auth/guards";

export const metadata = { title: "Members" };

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const status = (accountStatusEnum.enumValues as readonly string[]).includes(sp.status ?? "") ? (sp.status as AccountStatus) : undefined;
  const q = sp.q?.trim().slice(0, 80) || undefined;
  const rows = await listMembers({ status, q });

  const tab = (s?: AccountStatus) => {
    const params = new URLSearchParams();
    if (s) params.set("status", s);
    if (q) params.set("q", q);
    return `/admin/members${params.size ? `?${params}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Members" description="Everyone who has signed up. Real names and phones are visible only to admins." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {[undefined, ...accountStatusEnum.enumValues].map((s) => (
          <Link
            key={s ?? "all"}
            href={tab(s)}
            className={cn(
              "rounded-full px-3 py-1 text-sm",
              s === status ? "bg-ink-900 text-white" : "bg-white text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50",
            )}
          >
            {s ? humanize(s) : "All"}
          </Link>
        ))}
        <form className="ml-auto" action="/admin/members">
          {status && <input type="hidden" name="status" value={status} />}
          <input
            name="q"
            defaultValue={q}
            placeholder="Search name, email, alias"
            className="h-9 w-64 rounded-lg border border-ink-200 bg-white px-3 text-sm focus:border-brand-500 focus:outline-none"
          />
        </form>
      </div>
      {rows.length === 0 ? <EmptyState title="No members found" /> : <Card><MembersTable rows={rows} /></Card>}
    </>
  );
}
