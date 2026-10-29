import { cn } from "@/lib/cn";

/** Letter avatar so platform lists scan quickly without needing logos. */
export function PlatformMark({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-sm font-semibold text-brand-700", className)}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
