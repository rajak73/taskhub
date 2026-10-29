"use client";

import { useEffect, useRef, useState } from "react";
import { useFormState } from "@/components/ui/form-context";
import { SlidingPuzzle } from "@/components/games/sliding-puzzle";
import { cn } from "@/lib/cn";

const LINES = [
  "Claude aapki guide padh raha hai… 📖",
  "Chapters dhoondh raha hoon… 🔍",
  "Task 1, Task 2, Task 3… line mein laga raha hoon 🧱",
  "Purane tasks pehchaan raha hoon, taaki progress na jaaye 🧠",
  "Chai pee lo, bas aa hi gaya ☕",
  "Tab tak ek-do ⭐ pakad lo!",
  "Har task ek level hai, aur aap boss ho 😎",
  "Almost done… final touch de raha hoon ✨",
];

/**
 * Shown inside the guide import form while it's submitting (a Claude import
 * can take ~20–40s): rotating status lines, a timer, and a tiny catch-the-star
 * game so the wait is fun. Best score is kept in this browser only.
 */
export function ImportWaitScreen() {
  const { pending } = useFormState();
  if (!pending) return null;
  return <WaitScreen />;
}

function WaitScreen() {
  const [line, setLine] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [pos, setPos] = useState({ x: 50, y: 50 });
  const [pop, setPop] = useState<{ x: number; y: number; id: number } | null>(null);
  const [game, setGame] = useState<"star" | "puzzle">("star");
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      setBest(Number(localStorage.getItem("taskhub-star-best") ?? 0) || 0);
    } catch {
      // storage blocked — best score just isn't remembered
    }
    const tick = setInterval(() => setSeconds((s) => s + 1), 1000);
    const rotate = setInterval(() => setLine((l) => (l + 1) % LINES.length), 3500);
    const wander = setInterval(() => setPos(randomPos()), 1400); // the star runs away if you're slow
    return () => {
      clearInterval(tick);
      clearInterval(rotate);
      clearInterval(wander);
    };
  }, []);

  function catchStar() {
    const next = score + 1;
    setScore(next);
    setPop({ ...pos, id: next });
    setPos(randomPos());
    if (next > best) {
      setBest(next);
      try {
        localStorage.setItem("taskhub-star-best", String(next));
      } catch {
        // ignore
      }
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Importing guide">
      <div className="pop-in w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="bg-gradient-to-br from-brand-600 to-brand-900 px-5 py-5 text-white">
          <div className="flex items-center justify-between">
            <p className="font-semibold">Tasks ban rahe hain…</p>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs tabular-nums">{seconds}s</span>
          </div>
          <p className="mt-2 min-h-5 text-sm text-white/85" aria-live="polite">
            {LINES[line]}
          </p>
          <div className="mt-4 flex items-end gap-1.5" aria-hidden>
            {Array.from({ length: 8 }, (_, i) => (
              <span
                key={i}
                className="build-block block w-full rounded-md bg-white/80"
                style={{ height: 10 + ((i * 7) % 22), animationDelay: `${i * 0.15}s` }}
              />
            ))}
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="mb-3 flex gap-1.5" role="tablist" aria-label="Game">
            {(["star", "puzzle"] as const).map((g) => (
              <button
                key={g}
                type="button"
                role="tab"
                aria-selected={game === g}
                onClick={() => setGame(g)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium",
                  game === g ? "bg-brand-600 text-white" : "bg-ink-100 text-ink-700 hover:bg-ink-200",
                )}
              >
                {g === "star" ? "⭐ Star pakdo" : "🧩 Puzzle"}
              </button>
            ))}
          </div>
          {game === "puzzle" ? (
            <SlidingPuzzle size={3} compact />
          ) : (
            <>
              <div className="mb-2 flex items-center justify-end text-sm">
                <p className="tabular-nums text-ink-600">
                  Score <span className="font-semibold text-ink-900">{score}</span> · Best {best}
                </p>
              </div>
              <div ref={boxRef} className="relative h-44 overflow-hidden rounded-xl bg-ink-50 ring-1 ring-ink-200">
                <button
                  type="button"
                  onClick={catchStar}
                  aria-label="Catch the star"
                  className="star-target absolute flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-3xl hover:scale-110 focus-visible:outline-2 focus-visible:outline-brand-600"
                  style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                >
                  ⭐
                </button>
                {pop && (
                  <span
                    key={pop.id}
                    aria-hidden
                    className="pop-in pointer-events-none absolute -translate-x-1/2 text-sm font-bold text-amber-600"
                    style={{ left: `${pop.x}%`, top: `calc(${pop.y}% - 28px)` }}
                  >
                    +1
                  </span>
                )}
              </div>
            </>
          )}
          <p className="mt-3 text-xs text-ink-500">Page band mat karna. Import khatam hote hi ye screen apne aap hat jayegi.</p>
        </div>
      </div>
    </div>
  );
}

function randomPos() {
  return { x: 10 + Math.random() * 80, y: 15 + Math.random() * 70 };
}
