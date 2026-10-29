"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { SlidingPuzzle } from "./sliding-puzzle";
import { MemoryMatch } from "./memory-match";

const GAMES = [
  { id: "slide3", label: "🧩 Sliding 3×3", hint: "Easy — tiles ko 1 se 8 tak lagao." },
  { id: "slide4", label: "🧩 Sliding 4×4", hint: "Hard — 1 se 15 tak. Dimaag lagao!" },
  { id: "memory", label: "🃏 Memory match", hint: "Same emoji ke 8 jode dhoondho." },
] as const;

type GameId = (typeof GAMES)[number]["id"];

/** Tabbed puzzle corner for short breaks between tasks. */
export function BreakZone() {
  const [game, setGame] = useState<GameId>("slide3");
  const current = GAMES.find((g) => g.id === game)!;

  return (
    <div className="mx-auto max-w-xl">
      <div role="tablist" aria-label="Games" className="mb-4 flex flex-wrap gap-2">
        {GAMES.map((g) => (
          <button
            key={g.id}
            role="tab"
            type="button"
            aria-selected={g.id === game}
            onClick={() => setGame(g.id)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
              g.id === game ? "bg-brand-600 text-white" : "bg-white text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50",
            )}
          >
            {g.label}
          </button>
        ))}
      </div>
      <section role="tabpanel" className="rounded-2xl border border-ink-200 bg-white p-5 shadow-xs">
        <p className="mb-4 text-sm text-ink-600">{current.hint}</p>
        {game === "slide3" && <SlidingPuzzle key="3" size={3} />}
        {game === "slide4" && <SlidingPuzzle key="4" size={4} />}
        {game === "memory" && <MemoryMatch />}
      </section>
      <p className="mt-4 text-center text-xs text-ink-500">Best scores sirf is browser mein save hote hain. 5 minute ka break, phir wapas task pe! 💪</p>
    </div>
  );
}
