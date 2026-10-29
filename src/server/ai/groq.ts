/**
 * Minimal client for Groq's chat completions API (free tier), used by the
 * in-app assistant. Groq exposes an OpenAI-style HTTP endpoint, so a plain
 * fetch is enough — no SDK needed.
 */
import { env } from "@/server/env";
import { AppError } from "@/server/errors";

export type ChatTurn = { role: "user" | "assistant"; content: string };

const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

export function isGroqConfigured(): boolean {
  return Boolean(env().GROQ_API_KEY);
}

export async function groqChat(system: string, turns: ChatTurn[]): Promise<string> {
  const apiKey = env().GROQ_API_KEY;
  if (!apiKey) throw new AppError("BAD_STATE", "The assistant is off. Add GROQ_API_KEY to .env to turn it on.");

  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: env().GROQ_MODEL,
      messages: [{ role: "system", content: system }, ...turns],
      temperature: 0.2,
      max_tokens: 700,
    }),
    signal: AbortSignal.timeout(30_000),
  });

  if (res.status === 401) throw new AppError("BAD_STATE", "Groq rejected the API key. Check GROQ_API_KEY in .env.");
  if (res.status === 429) throw new AppError("RATE_LIMITED", "The assistant is busy (free-tier limit). Try again in a minute.");
  if (!res.ok) {
    console.error("[groq] error", res.status, await res.text().catch(() => ""));
    throw new AppError("BAD_STATE", "The assistant couldn't answer right now. Try again.");
  }
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return data.choices?.[0]?.message?.content?.trim() || "Sorry, I don't have an answer for that.";
}
