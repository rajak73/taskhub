import Link from "next/link";
import { listActivePlatforms } from "@/server/services/catalog";
import { Badge, EmptyState, PageHeader } from "@/components/ui/primitives";
import { PlatformSearch } from "@/components/shared/platform-search";
import { PlatformMark } from "@/components/shared/platform-mark";

export const metadata = { title: "Platforms" };

export default async function PlatformsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const platforms = await listActivePlatforms(q);
  return (
    <>
      <PageHeader title="Platforms" description="Choose the platform you work on. You'll then pick a project inside it." />
      <PlatformSearch defaultValue={q} className="mb-6" />
      {platforms.length === 0 ? (
        q ? (
          <EmptyState title={`Nothing matches “${q}”`} description="Try another platform or project name." />
        ) : (
          <EmptyState title="No platforms yet" description="The admin team hasn't added any platforms. Check back soon." />
        )
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {platforms.map((p) => (
            <Link
              key={p.id}
              href={`/app/platforms/${p.slug}`}
              className="group flex flex-col rounded-xl border border-ink-200 bg-white p-5 shadow-xs transition hover:border-brand-500 hover:shadow-sm"
            >
              <div className="flex items-center gap-3">
                <PlatformMark name={p.name} />
                <h2 className="font-semibold text-ink-900 group-hover:text-brand-700">{p.name}</h2>
              </div>
              <p className="mt-2 line-clamp-3 flex-1 text-sm text-ink-600">{p.description}</p>
              <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink-500">
                <span>
                  {p.projectCount} project{p.projectCount === 1 ? "" : "s"}
                </span>
                {p.liveCount > 0 && <Badge tone="success">{p.liveCount} live</Badge>}
                {p.upcomingCount > 0 && <Badge tone="info">{p.upcomingCount} upcoming</Badge>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

