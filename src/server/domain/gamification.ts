/**
 * Pure rules for XP, levels, streaks and badges. No database — fully
 * unit-tested. Everything is derived from the member's own task progress,
 * so there is nothing extra to store or keep in sync.
 */

export const XP = { started: 10, submitted: 40, completed: 100 } as const;
const LEVEL_STEP = 300; // XP needed grows by this much each level

export type ProgressLike = {
  status: "IN_PROGRESS" | "SUBMITTED" | "CHANGES_REQUESTED" | "COMPLETED";
  createdAt: Date;
  submittedAt: Date | null;
  reviewedAt: Date | null;
  projectId: string;
  chapter: string | null;
};

export type ChapterTotals = Map<string, number>; // `${projectId}::${chapter}` → published task count

export type Badge = { id: string; emoji: string; name: string; hint: string; earned: boolean };

export function xpFor(progress: ProgressLike[]): number {
  let xp = 0;
  for (const p of progress) {
    xp += XP.started;
    if (p.submittedAt || p.status === "SUBMITTED" || p.status === "COMPLETED") xp += XP.submitted;
    if (p.status === "COMPLETED") xp += XP.completed;
  }
  return xp;
}

/** Level n needs LEVEL_STEP × n(n-1)/2 total XP: 0, 300, 900, 1800, … */
export function levelFor(xp: number) {
  let level = 1;
  while (xp >= (LEVEL_STEP * (level * (level + 1))) / 2) level++;
  const floor = (LEVEL_STEP * (level * (level - 1))) / 2;
  const next = (LEVEL_STEP * (level * (level + 1))) / 2;
  return { level, title: levelTitle(level), intoLevel: xp - floor, levelSize: next - floor };
}

function levelTitle(level: number): string {
  const titles = ["Rookie", "Explorer", "Hustler", "Pro Tasker", "Task Ninja", "AI Whisperer", "Legend"];
  return titles[Math.min(level - 1, titles.length - 1)];
}

/** Day key in Indian time, so a streak follows the user's calendar day. */
export function dayKey(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
}

/** Consecutive active days ending today (or yesterday, so the streak isn't lost before you work today). */
export function streakFor(progress: ProgressLike[], now = new Date()): { current: number; best: number; activeToday: boolean } {
  const days = new Set<string>();
  for (const p of progress) for (const d of [p.createdAt, p.submittedAt, p.reviewedAt]) if (d) days.add(dayKey(d));
  const sorted = [...days].sort();

  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    run = prev && dayKey(new Date(Date.parse(`${prev}T12:00:00+05:30`) + 86_400_000)) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }

  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getTime() - 86_400_000));
  const activeToday = days.has(today);
  let current = 0;
  let cursor = activeToday ? today : days.has(yesterday) ? yesterday : null;
  while (cursor && days.has(cursor)) {
    current++;
    cursor = dayKey(new Date(Date.parse(`${cursor}T12:00:00+05:30`) - 86_400_000));
  }
  return { current, best, activeToday };
}

export function badgesFor(progress: ProgressLike[], chapterTotals: ChapterTotals, projectsJoined: number, bestStreak: number): Badge[] {
  const completed = progress.filter((p) => p.status === "COMPLETED");
  const submitted = progress.filter((p) => p.submittedAt || p.status === "SUBMITTED" || p.status === "COMPLETED");

  const doneByChapter = new Map<string, number>();
  for (const p of completed) {
    if (!p.chapter) continue;
    const key = `${p.projectId}::${p.chapter}`;
    doneByChapter.set(key, (doneByChapter.get(key) ?? 0) + 1);
  }
  const chapterDone = [...doneByChapter].some(([key, n]) => n >= (chapterTotals.get(key) ?? Infinity));
  const activeProjects = new Set(progress.filter((p) => p.status !== "COMPLETED").map((p) => p.projectId)).size;

  return [
    { id: "first-step", emoji: "👣", name: "First step", hint: "Start your first task", earned: progress.length > 0 },
    { id: "shipper", emoji: "🚀", name: "Shipper", hint: "Submit a task", earned: submitted.length > 0 },
    { id: "finisher", emoji: "✅", name: "Finisher", hint: "Complete a task", earned: completed.length > 0 },
    { id: "chapter", emoji: "📘", name: "Chapter master", hint: "Finish a whole chapter", earned: chapterDone },
    { id: "juggler", emoji: "🤹", name: "Multi-tasker", hint: "Work on 3 projects at once", earned: activeProjects >= 3 || projectsJoined >= 3 },
    { id: "on-fire", emoji: "🔥", name: "On fire", hint: "3-day streak", earned: bestStreak >= 3 },
    { id: "week", emoji: "🗓️", name: "Week warrior", hint: "7-day streak", earned: bestStreak >= 7 },
    { id: "ten", emoji: "🏆", name: "Top 10", hint: "Complete 10 tasks", earned: completed.length >= 10 },
  ];
}
