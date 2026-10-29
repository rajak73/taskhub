"use client";

import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";
import { formatClock, isSolved, movableTiles, shuffledBoard, slide, solvedBoard, tileForArrow } from "@/lib/puzzles";
import { loadBest, saveBest } from "./best-score";

/**
 * Classic sliding-number puzzle. Click a tile next to the gap, or use the
 * arrow keys while the board is focused. Best (fewest moves) is kept per size.
 */
export function SlidingPuzzle({ size = 3, compact = false }: { size?: 3 | 4; compact?: boolean }) {
  // Start solved so server and client render the same markup; shuffle after mount.
  const [board, setBoard] = useState(() => solvedBoard(size));
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [started, setStarted] = useState(false);
  const [won, setWon] = useState(false);
  const [best, setBest] = useState<number | null>(null);
  const bestKey = `sliding-${size}`;

  const reset = useCallback(() => {
    setBoard(shuffledBoard(size));
    setMoves(0);
    setSeconds(0);
    setStarted(false);
    setWon(false);
  }, [size]);

  useEffect(() => {
    reset();
    setBest(loadBest(bestKey));
  }, [reset, bestKey]);

  useEffect(() => {
    if (!started || won) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [started, won]);

  function move(index: number) {
    if (won) return;
    const next = slide(board, size, index);
    if (next === board) return;
    const count = moves + 1;
    setBoard(next);
    setMoves(count);
    setStarted(true);
    if (isSolved(next)) {
      setWon(true);
      if (best === null || count < best) {
        setBest(count);
        saveBest(bestKey, count);
      }
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown" && e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const index = tileForArrow(board, size, e.key);
    if (index !== null) move(index);
  }

  const movable = new Set(movableTiles(board, size));
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="tabular-nums text-ink-600">
          Moves <span className="font-semibold text-ink-900">{moves}</span> · {formatClock(seconds)}
          {best !== null && <span className="text-ink-500"> · Best {best}</span>}
        </p>
        <button type="button" onClick={reset} className="rounded-lg px-2.5 py-1 text-sm font-medium text-brand-600 hover:bg-brand-50">
          ↻ New game
        </button>
      </div>

      <div
        role="grid"
        tabIndex={0}
        onKeyDown={onKeyDown}
        aria-label={`Sliding puzzle ${size} by ${size}. Use arrow keys or click a tile next to the gap.`}
        className={cn(
          "relative mx-auto grid aspect-square w-full gap-1.5 rounded-xl bg-ink-200 p-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600",
          compact ? "max-w-56" : "max-w-sm",
        )}
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      >
        {board.map((tile, i) =>
          tile === 0 ? (
            <span key="gap" aria-hidden className="rounded-lg" />
          ) : (
            <button
              key={tile}
              type="button"
              tabIndex={-1}
              onClick={() => move(i)}
              aria-label={`Tile ${tile}`}
              className={cn(
                "flex items-center justify-center rounded-lg font-bold tabular-nums shadow-sm transition-colors",
                compact ? "text-lg" : size === 4 ? "text-2xl" : "text-3xl",
                tile === i + 1 ? "bg-emerald-500 text-white" : "bg-white text-ink-900",
                movable.has(i) && !won ? "cursor-pointer hover:bg-brand-50 hover:text-brand-700" : "cursor-default",
              )}
            >
              {tile}
            </button>
          ),
        )}
        {won && (
          <div className="pop-in absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-ink-900/80 text-center text-white">
            <p className="text-3xl">🏆</p>
            <p className="mt-1 font-semibold">Solved in {moves} moves!</p>
            <p className="text-sm text-white/80">{formatClock(seconds)}</p>
            <button type="button" onClick={reset} className="mt-3 rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-ink-900 hover:bg-ink-100">
              Play again
            </button>
          </div>
        )}
      </div>
      {!compact && <p className="mt-3 text-center text-xs text-ink-500">Green tile = sahi jagah pe. Arrow keys bhi chalte hain.</p>}
    </div>
  );
}
