import type { Badge } from "@/server/domain/gamification";

type Stats = {
  xp: number;
  level: number;
  title: string;
  intoLevel: number;
  levelSize: number;
  streak: { current: number; best: number; activeToday: boolean };
  badges: Badge[];
};

/** Dashboard hero: level, XP bar, streak and badges. */
export function PlayerCard({ name, stats }: { name: string; stats: Stats }) {
  const pct = Math.round((stats.intoLevel / stats.levelSize) * 100);
  const earned = stats.badges.filter((b) => b.earned).length;

  return (
    <section className="mb-8 overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900 text-white shadow-lg">
      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-white/15 text-2xl font-bold tabular-nums ring-1 ring-white/25">
              {stats.level}
            </span>
            <div>
              <p className="text-sm text-white/70">Level {stats.level}</p>
              <p className="text-xl font-semibold">
                {name} · {stats.title}
              </p>
            </div>
          </div>
          <div className="mt-5">
            <div className="mb-1.5 flex justify-between text-xs text-white/80">
              <span className="tabular-nums">{stats.xp} XP</span>
              <span className="tabular-nums">
                {stats.levelSize - stats.intoLevel} XP to level {stats.level + 1}
              </span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-white/15">
              <div className="xp-fill h-full rounded-full bg-gradient-to-r from-amber-300 to-yellow-200" style={{ width: `${Math.max(pct, 2)}%` }} />
            </div>
            <p className="mt-2 text-xs text-white/70">Start +10 · Submit +40 · Complete +100 XP</p>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-2xl bg-white/10 px-5 py-4 ring-1 ring-white/15">
          <span className={stats.streak.current > 0 ? "flame text-4xl" : "text-4xl opacity-40 grayscale"} aria-hidden>
            🔥
          </span>
          <div>
            <p className="text-3xl font-bold tabular-nums">{stats.streak.current}</p>
            <p className="text-xs text-white/80">day streak · best {stats.streak.best}</p>
            {!stats.streak.activeToday && stats.streak.current > 0 && <p className="mt-1 text-xs font-medium text-amber-200">Aaj ek task karo, streak bachao!</p>}
          </div>
        </div>
      </div>

      <div className="border-t border-white/15 bg-black/10 px-5 py-4 sm:px-6">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-white/70">
          Badges · {earned}/{stats.badges.length}
        </p>
        <ul className="flex flex-wrap gap-2">
          {stats.badges.map((b) => (
            <li
              key={b.id}
              title={`${b.name} — ${b.hint}`}
              className={
                b.earned
                  ? "flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-sm font-medium ring-1 ring-white/30"
                  : "flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1 text-sm text-white/50"
              }
            >
              <span aria-hidden className={b.earned ? "" : "grayscale"}>
                {b.earned ? b.emoji : "🔒"}
              </span>
              {b.name}
              <span className="sr-only">{b.earned ? "(earned)" : `(locked: ${b.hint})`}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
