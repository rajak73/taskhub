"use client";

import { useEffect, useState } from "react";

const COLORS = ["#3a56e4", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#ec4899", "#facc15"];

/**
 * One-shot confetti burst plus a toast. Pure CSS (no canvas, no library);
 * skipped for people who prefer reduced motion. Removes `?yay=` from the URL
 * so a refresh doesn't replay it.
 */
export function Celebrate({ title, text }: { title: string; text: string }) {
  const [pieces, setPieces] = useState<Array<{ left: number; delay: number; duration: number; color: string; rotate: number; size: number }>>([]);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("yay");
    window.history.replaceState(null, "", url);

    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPieces(
        Array.from({ length: 90 }, () => ({
          left: Math.random() * 100,
          delay: Math.random() * 0.4,
          duration: 2.2 + Math.random() * 1.6,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          rotate: Math.random() * 360,
          size: 6 + Math.random() * 6,
        })),
      );
    }
    const t = setTimeout(() => setVisible(false), 4500);
    return () => clearTimeout(t);
  }, []);

  if (!visible) return null;
  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
        {pieces.map((p, i) => (
          <span
            key={i}
            className="confetti-piece"
            style={{
              left: `${p.left}%`,
              width: p.size,
              height: p.size * 0.45,
              background: p.color,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.duration}s`,
              transform: `rotate(${p.rotate}deg)`,
            }}
          />
        ))}
      </div>
      <div role="status" className="pop-in fixed left-1/2 top-6 z-50 w-[min(24rem,calc(100%-2rem))] -translate-x-1/2 rounded-2xl bg-ink-900 px-5 py-4 text-center text-white shadow-xl">
        <p className="text-lg font-semibold">{title}</p>
        <p className="mt-0.5 text-sm text-white/80">{text}</p>
      </div>
    </>
  );
}
