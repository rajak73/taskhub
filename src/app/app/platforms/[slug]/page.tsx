import Link from "next/link";
import { requireApprovedMember } from "@/server/auth/guards";
import { getActivePlatformWithProjects } from "@/server/services/catalog";
import { loadOr404 } from "@/server/page";
import { Badge, EmptyState, PageHeader } from "@/components/ui/primitives";
import { ProjectStatusBadge } from "@/components/ui/status-badges";
import { getSettings } from "@/server/services/settings";
import { formatTaskPrice } from "@/lib/format";

export default async function PlatformPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await requireApprovedMember();
  const [platform, settings] = await Promise.all([loadOr404(getActivePlatformWithProjects(slug, user.id)), getSettings()]);

  return (
    <>
      <PageHeader
        breadcrumb={<Link href="/app/platforms" className="hover:text-ink-900">← Platforms</Link>}
        title={platform.name}
        description={platform.description}
        actions={
          platform.websiteUrl && (
            <a href={platform.websiteUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-brand-600 hover:underline">
              Visit platform ↗
            </a>
          )
        }
      />
      {platform.projects.length === 0 ? (
        <EmptyState title="No projects yet" description="Projects for this platform will appear here." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {platform.projects.map((p) => (
            <Link
              key={p.id}
              href={`/app/projects/${p.id}`}
              className="group rounded-xl border border-ink-200 bg-white p-5 shadow-xs transition hover:border-brand-500 hover:shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-semibold text-ink-900 group-hover:text-brand-700">{p.name}</h2>
                <div className="flex shrink-0 gap-1.5">
                  <ProjectStatusBadge status={p.status} />
                  {p.enrolled && <Badge tone="brand">Joined</Badge>}
                </div>
              </div>
              <p className="mt-1 line-clamp-3 text-sm text-ink-600">{p.description}</p>
              <p className="mt-3 text-xs font-medium text-ink-500">
                {p.taskCount} task{p.taskCount === 1 ? "" : "s"} · {formatTaskPrice(p.pricePerTaskPaise, settings.paymentsEnabled)}
              </p>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
