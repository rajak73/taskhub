/** Instant feedback while a member page loads (most of them run several queries). */
export default function Loading() {
  return (
    <div className="space-y-4 motion-safe:animate-pulse" role="status" aria-label="Loading">
      <div className="h-8 w-56 max-w-full rounded-lg bg-ink-100" />
      <div className="h-4 w-80 max-w-full rounded bg-ink-100" />
      <div className="grid gap-4 pt-2 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="h-36 rounded-xl bg-ink-100" />
        ))}
      </div>
    </div>
  );
}
