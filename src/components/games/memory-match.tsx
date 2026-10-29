"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { formatClock, memoryDeck } from "@/lib/puzzles";
import { loadBest, saveBest } from "./best-score";

const SYMBOLS = ["🤖", "🧠", "📚", "✍️", "🔍", "⭐", "🚀", "🎯"];

/** Flip two cards; matching pairs stay open. Best = fewest turns. */
export function MemoryMatch() {
  // Unshuffled first render keeps server/client markup identical; shuffle after mount.
  const [deck, setDeck] = useState(() => [...SYMBOLS, ...SYMBOLS]);
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [turns, setTurns] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [started, setStarted] = useState(false);
  const [best, setBest] = useState<number | null>(null);
  const won = matched.size === deck.length;

  const reset = useCallback(() => {
    setDeck(memoryDeck(SYMBOLS));
    setOpen([]);
    setMatched(new Set());
    setTurns(0);
    setSeconds(0);
    setStarted(false);
  }, []);

  useEffect(() => {
    reset();
    setBest(loadBest("memory"));
  }, [reset]);

  useEffect(() => {
    if (!started || won) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [started, won]);

  // Two open cards: keep them if they match, otherwise flip back after a moment.
  useEffect(() => {
    if (open.length !== 2) return;
    const [a, b] = open;
    if (deck[a] === deck[b]) {
      const next = new Set(matched).add(a).add(b);
      setMatched(next);
      setOpen([]);
      if (next.size === deck.length && (best === null || turns < best)) {
        setBest(turns);
        saveBest("memory", turns);
      }
      return;
    }
    const t = setTimeout(() => setOpen([]), 700);
    return () => clearTimeout(t);
  }, [open, deck, matched, turns, best]);

  function flip(i: number) {
    if (open.length === 2 || open.includes(i) || matched.has(i)) return;
    setStarted(true);
    if (open.length === 1) setTurns((t) => t + 1);
    setOpen([...open, i]);
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="tabular-nums text-ink-600">
          Turns <span className="font-semibold text-ink-900">{turns}</span> · Pairs {matched.size / 2}/{SYMBOLS.length} · {formatClock(seconds)}
          {best !== null && <span className="text-ink-500"> · Best {best}</span>}
        </p>
        <button type="button" onClick={reset} className="rounded-lg px-2.5 py-1 text-sm font-medium text-brand-600 hover:bg-brand-50">
          ↻ New game
        </button>
      </div>

      <div className="relative mx-auto grid max-w-sm grid-cols-4 gap-2">
        {deck.map((symbol, i) => {
          const faceUp = open.includes(i) || matched.has(i);
          return (
            <button
              key={i}
              type="button"
              onClick={() => flip(i)}
              aria-label={faceUp ? `Card ${symbol}` : "Hidden card"}
              className={cn(
                "flex aspect-square items-center justify-center rounded-xl text-3xl shadow-sm transition-all duration-200",
                faceUp ? "bg-white ring-1 ring-ink-200" : "bg-gradient-to-br from-brand-500 to-brand-700 hover:scale-[1.04]",
                matched.has(i) && "bg-emerald-50 ring-emerald-300",
              )}
            >
              {faceUp ? symbol : <span className="text-lg text-white/70">?</span>}
            </button>
          );
        })}
        {won && (
          <div className="pop-in absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-ink-900/80 text-center text-white">
            <p className="text-3xl">🎉</p>
            <p className="mt-1 font-semibold">All pairs in {turns} turns!</p>
            <p className="text-sm text-white/80">{formatClock(seconds)}</p>
            <button type="button" onClick={reset} className="mt-3 rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-ink-900 hover:bg-ink-100">
              Play again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
