import Link from "next/link";
import { requireApprovedMember } from "@/server/auth/guards";
import { listMemberProgress, memberGameStats, memberProjectOverview } from "@/server/services/progress";
import { listActivePlatforms, listOpenProjects } from "@/server/services/catalog";
import { getMemberBilling } from "@/server/services/billing";
import { getSettings } from "@/server/services/settings";
import { Card, CardBody, CardHeader, EmptyState, PageHeader, ProgressBar, Stat, Table, Td } from "@/components/ui/primitives";
import { ProgressBadge, ProjectStatusBadge } from "@/components/ui/status-badges";
import { LinkButton } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { PlatformSearch } from "@/components/shared/platform-search";
import { PlatformMark } from "@/components/shared/platform-mark";
import { PlayerCard } from "@/components/shared/player-card";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Dashboard" };

export default async function MemberDashboard() {
  const user = await requireApprovedMember();
  const [projects, progress, billing, platforms, open, game, settings] = await Promise.all([
    memberProjectOverview(user.id),
    listMemberProgress(user.id),
    getMemberBilling(user.id),
    listActivePlatforms(),
    listOpenProjects(),
    memberGameStats(user.id),
    getSettings(),
  ]);
  const completed = progress.filter((p) => p.status === "COMPLETED").length;
  const inProgress = progress.filter((p) => p.status === "IN_PROGRESS" || p.status === "CHANGES_REQUESTED").length;
  const needsAction = progress.filter((p) => p.status === "CHANGES_REQUESTED");

  return (
    <>
      <PageHeader
        title={`Hi, ${user.fullName.split(" ")[0]}`}
        description="All your platforms, projects and tasks in one place."
        actions={<LinkButton href="/app/platforms">Browse platforms</LinkButton>}
      />

      <PlayerCard name={user.fullName.split(" ")[0]} stats={game} />

      <PlatformSearch className="mb-6" />

      {needsAction.length > 0 && (
        <Alert tone="warning" className="mb-6">
          {needsAction.length} task{needsAction.length > 1 ? "s need" : " needs"} changes.{" "}
          <Link href={`/app/tasks/${needsAction[0].taskId}`} className="font-medium underline">
            Open {needsAction[0].taskTitle}
          </Link>
        </Alert>
      )}

      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Projects running" value={projects.length} />
        <Stat label="Tasks in progress" value={inProgress} />
        <Stat label="Tasks completed" value={completed} />
        <Stat
          label={settings.paymentsEnabled ? "Subscription" : "Plan"}
          value={!settings.paymentsEnabled ? "Free" : billing.current ? "Active" : "Free"}
          hint={
            !settings.paymentsEnabled
              ? "All tasks are open"
              : billing.current
                ? `Renews/ends ${formatDate(billing.current.currentPeriodEnd)}`
                : "Task 1 of each project is free"
          }
        />
      </div>

      <section className="mb-8">
        <h2 className="mb-3 text-base font-semibold text-ink-900">My projects</h2>
        {projects.length === 0 ? (
          <EmptyState
            title="No projects yet"
            description="Pick a platform, then join a project to start its tasks."
            action={<LinkButton href="/app/platforms" size="sm">Browse platforms</LinkButton>}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((p) => (
              <Card key={p.projectId} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ink-500">{p.platformName}</p>
                    <Link href={`/app/projects/${p.projectId}`} className="font-semibold text-ink-900 hover:text-brand-700">
                      {p.projectName}
                    </Link>
                  </div>
                  <ProjectStatusBadge status={p.status} />
                </div>
                <ProgressBar value={p.done} max={p.total} className="mt-4" />
                <div className="mt-4 flex-1 text-sm">
                  {p.total === 0 ? (
                    <p className="text-ink-500">No tasks yet.</p>
                  ) : p.next ? (
                    <p className="text-ink-600">
                      Next: <span className="font-medium text-ink-900">Task {p.next.position}. {p.next.title}</span>
                      {p.next.chapter && <span className="block text-xs text-ink-500">{p.next.chapter}</span>}
                    </p>
                  ) : (
                    <p className="font-medium text-emerald-700">All tasks done 🎉</p>
                  )}
                </div>
                {p.next && (
                  <LinkButton href={`/app/tasks/${p.next.id}`} size="sm" className="mt-4 self-start">
                    {p.next.progress ? "Continue" : "Start"} →
                  </LinkButton>
                )}
              </Card>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Live & upcoming projects" actions={<Link href="/app/platforms" className="text-sm text-brand-600 hover:underline">All →</Link>} />
          {open.length === 0 ? (
            <CardBody>
              <p className="text-sm text-ink-500">Projects marked Live or Upcoming show here.</p>
            </CardBody>
          ) : (
            <ul className="divide-y divide-ink-100">
              {open.slice(0, 10).map((p) => (
                <li key={p.id}>
                  <Link href={`/app/projects/${p.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-ink-50">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink-900">{p.name}</p>
                      <p className="text-xs text-ink-500">{p.platformName}</p>
                    </div>
                    <ProjectStatusBadge status={p.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Recent task activity" />
          {progress.length === 0 ? (
            <CardBody>
              <p className="text-sm text-ink-500">Tasks you start will show here.</p>
            </CardBody>
          ) : (
            <Table head={["Task", "Status", "Updated"]}>
              {progress.slice(0, 8).map((p) => (
                <tr key={p.progressId}>
                  <Td>
                    <Link href={`/app/tasks/${p.taskId}`} className="font-medium text-ink-900 hover:text-brand-600">
                      {p.taskPosition}. {p.taskTitle}
                    </Link>
                    <p className="text-xs text-ink-500">{p.projectName}</p>
                  </Td>
                  <Td>
                    <ProgressBadge status={p.status} />
                  </Td>
                  <Td className="whitespace-nowrap text-ink-500">{formatDate(p.updatedAt)}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>

      <section className="mt-8">
        <h2 className="mb-3 text-base font-semibold text-ink-900">Platforms</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {platforms.map((p) => (
            <Link
              key={p.id}
              href={`/app/platforms/${p.slug}`}
              className="flex items-center gap-2.5 rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm font-medium text-ink-800 shadow-xs hover:border-brand-500"
            >
              <PlatformMark name={p.name} className="size-7 text-xs" />
              <span className="truncate">{p.name}</span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
