import { cn } from "@/lib/cn";

/** Plain GET search into /app/platforms?q=… — works without JavaScript. */
export function PlatformSearch({ defaultValue, className }: { defaultValue?: string; className?: string }) {
  return (
    <form action="/app/platforms" role="search" className={cn("flex gap-2", className)}>
      <input
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder="Search platforms or projects — Outlier, Turing, Handshake…"
        aria-label="Search platforms or projects"
        className="min-w-0 flex-1 rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm shadow-xs placeholder:text-ink-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
      />
      <button className="rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">Search</button>
    </form>
  );
}
