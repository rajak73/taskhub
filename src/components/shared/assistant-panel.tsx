"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { cn } from "@/lib/cn";
import { Markdown } from "@/components/ui/markdown";

type Turn = { role: "user" | "assistant"; content: string };

const SUGGESTIONS = ["Kaun se projects abhi LIVE hain?", "Upcoming projects batao", "Mera agla task kya hai?"];

/**
 * Floating chatbot (bottom-right). Talks to /api/assistant, which answers from
 * the catalog and the user's own progress. History lives only in this tab.
 */
export function AssistantPanel({ enabled, isAdmin = false }: { enabled: boolean; isAdmin?: boolean }) {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [turns, pending, open]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || pending) return;
    const next = [...turns, { role: "user" as const, content }];
    setTurns(next);
    setInput("");
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-10) }),
      });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) throw new Error(data.error ?? "The assistant couldn't answer. Try again.");
      setTurns([...next, { role: "assistant", content: data.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setPending(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(input);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? "Close assistant" : "Open assistant"}
        className="fixed bottom-4 right-4 z-40 flex h-12 items-center gap-2 rounded-full bg-brand-600 px-4 text-sm font-medium text-white shadow-lg hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        <span aria-hidden>{open ? "✕" : "✦"}</span>
        <span className="hidden sm:inline">{open ? "Close" : "Ask assistant"}</span>
      </button>

      {open && (
        <section
          aria-label="Assistant"
          className="fixed inset-x-3 bottom-20 z-40 flex max-h-[min(36rem,calc(100dvh-7rem))] flex-col overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-xl sm:inset-x-auto sm:right-4 sm:w-96"
        >
          <header className="border-b border-ink-100 px-4 py-3">
            <p className="font-semibold text-ink-900">Assistant</p>
            <p className="text-xs text-ink-500">Platforms, projects (live / upcoming) aur aapke tasks ke baare mein poochho.</p>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {!enabled && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {isAdmin ? (
                  <>
                    Assistant abhi off hai. <code>.env</code> mein <code>GROQ_API_KEY</code> daalo aur server restart karo.
                  </>
                ) : (
                  "Assistant jaldi aa raha hai. Tab tak koi sawaal ho toh Messages mein hamari team se poochho."
                )}
              </p>
            )}
            {enabled && turns.length === 0 && (
              <div className="space-y-2">
                <p className="text-sm text-ink-600">Try:</p>
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void send(s)}
                    className="block w-full rounded-lg border border-ink-200 px-3 py-2 text-left text-sm text-ink-800 hover:border-brand-500 hover:bg-brand-50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            {turns.map((t, i) => (
              <div key={i} className={cn("flex", t.role === "user" ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[85%] rounded-2xl px-3 py-2 text-sm",
                    t.role === "user" ? "bg-brand-600 text-white" : "bg-ink-100 text-ink-900",
                  )}
                >
                  {t.role === "assistant" ? <Markdown>{t.content}</Markdown> : <p className="whitespace-pre-wrap">{t.content}</p>}
                </div>
              </div>
            ))}
            {pending && <p className="text-sm text-ink-500">Soch raha hoon…</p>}
            {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
          </div>

          <form onSubmit={onSubmit} className="flex gap-2 border-t border-ink-100 p-3">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={!enabled}
              maxLength={2000}
              placeholder="Apna sawaal likho…"
              aria-label="Your question"
              className="min-w-0 flex-1 rounded-lg border border-ink-200 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 disabled:bg-ink-50"
            />
            <button
              type="submit"
              disabled={!enabled || pending || !input.trim()}
              className="rounded-lg bg-brand-600 px-3 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              Send
            </button>
          </form>
        </section>
      )}
    </>
  );
}
