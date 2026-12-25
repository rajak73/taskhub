"use client";

import { useEffect, useState } from "react";
import { useFormState } from "@/components/ui/form-context";

const LINES = [
  "Claude aapki guide padh raha hai… 📖",
  "Chapters dhoondh raha hoon… 🔍",
  "Task 1, Task 2, Task 3… line mein laga raha hoon 🧱",
  "Purane tasks pehchaan raha hoon, taaki progress na jaaye 🧠",
  "Chai pee lo, bas aa hi gaya ☕",
  "Almost done… final touch de raha hoon ✨",
];

/** Shown inside the guide import form while it's submitting (a Claude import can take a minute or two). */
export function ImportWaitScreen() {
  const { pending } = useFormState();
  return pending ? <WaitScreen /> : null;
}

function WaitScreen() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const tick = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(tick);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Importing guide">
      <div className="pop-in w-full max-w-md rounded-2xl bg-gradient-to-br from-brand-600 to-brand-900 px-5 py-5 text-white shadow-2xl">
        <div className="flex items-center justify-between">
          <p className="font-semibold">Tasks ban rahe hain…</p>
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs tabular-nums">{seconds}s</span>
        </div>
        <p className="mt-2 min-h-5 text-sm text-white/85" aria-live="polite">
          {LINES[Math.floor(seconds / 4) % LINES.length]}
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
        <p className="mt-4 text-xs text-white/70">Page band mat karna. Import khatam hote hi ye screen apne aap hat jayegi.</p>
      </div>
    </div>
  );
}
