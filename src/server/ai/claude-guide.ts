/**
 * Uses Claude to split a free-form Markdown guide into chapters and tasks.
 *
 * Claude only returns the structure (titles, summaries, line ranges, and which
 * existing task each one continues). Task bodies are sliced from the original
 * Markdown, so nothing the admin wrote is paraphrased or lost, and the response
 * stays small no matter how long the guide is.
 */
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { sliceLines, summarize, type ExistingTask, type ParsedTask } from "@/server/domain/guide";

const SYSTEM = `You organise a training guide written in Markdown into chapters and numbered tasks for a task-tracking app.

The guide's lines are numbered like "12| text". Read the whole guide and split it into tasks a person completes one at a time, grouped into chapters in the order they appear. Every line of real content belongs to exactly one task; ranges must not overlap and must stay in document order. If the author already used headings for chapters and tasks, follow their structure. If the guide has no chapters, use one chapter named after the project.

For each task give:
- title: short, without a "Task N:" prefix
- summary: one plain sentence saying what the task is about
- startLine / endLine: the inclusive line range of the task's content in the guide, including its heading
- submissionHint: what the person should note or submit when done, or null if the guide doesn't say
- matchTaskId: if this task is the same piece of work as one of the existing tasks listed (even if renamed or rewritten), that task's id; otherwise null. Use each id at most once.`;

const outputSchema = {
  type: "object",
  additionalProperties: false,
  required: ["chapters"],
  properties: {
    chapters: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "tasks"],
        properties: {
          title: { type: "string" },
          tasks: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["title", "summary", "startLine", "endLine", "submissionHint", "matchTaskId"],
              properties: {
                title: { type: "string" },
                summary: { type: "string" },
                startLine: { type: "integer" },
                endLine: { type: "integer" },
                submissionHint: { type: ["string", "null"] },
                matchTaskId: { type: ["string", "null"] },
              },
            },
          },
        },
      },
    },
  },
} as const;

const resultSchema = z.object({
  chapters: z.array(
    z.object({
      title: z.string(),
      tasks: z.array(
        z.object({
          title: z.string(),
          summary: z.string(),
          startLine: z.number().int(),
          endLine: z.number().int(),
          submissionHint: z.string().nullable(),
          matchTaskId: z.string().nullable(),
        }),
      ),
    }),
  ),
});

export function isClaudeConfigured(): boolean {
  return Boolean(env().ANTHROPIC_API_KEY);
}

export async function parseGuideWithClaude(input: {
  projectName: string;
  markdown: string;
  existing: ExistingTask[];
}): Promise<ParsedTask[]> {
  const apiKey = env().ANTHROPIC_API_KEY;
  if (!apiKey) throw new AppError("BAD_STATE", "Claude isn't set up. Add ANTHROPIC_API_KEY to .env, or use the heading parser.");

  const numbered = input.markdown
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line, i) => `${i + 1}| ${line}`)
    .join("\n");
  const existingList = input.existing.length
    ? input.existing.map((t) => `- id=${t.id} · #${t.position} · ${t.title}`).join("\n")
    : "(none — this is the first import)";

  const client = new Anthropic({ apiKey });
  let response: Anthropic.Beta.BetaMessage;
  try {
    // xhigh effort thinks for a while (often 1–2 min), so stream to avoid HTTP timeouts.
    const stream = client.beta.messages.stream({
      model: env().CLAUDE_MODEL,
      max_tokens: 64000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      output_config: { effort: "xhigh", format: { type: "json_schema", schema: outputSchema } },
      messages: [
        {
          role: "user",
          content: `Project: ${input.projectName}\n\nExisting tasks:\n${existingList}\n\nGuide:\n${numbered}`,
        },
      ],
    });
    response = await stream.finalMessage();
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new AppError("BAD_STATE", "Claude rejected the API key. Check ANTHROPIC_API_KEY in .env.");
    if (err instanceof Anthropic.RateLimitError) throw new AppError("RATE_LIMITED", "Claude is rate-limited right now. Try again in a minute.");
    if (err instanceof Anthropic.APIError) throw new AppError("BAD_STATE", `Claude API error (${err.status ?? "network"}). Try again, or use the heading parser.`);
    throw err;
  }

  if (response.stop_reason === "refusal") throw new AppError("BAD_STATE", "Claude declined to process this guide. Try the heading parser.");
  if (response.stop_reason === "max_tokens") throw new AppError("BAD_STATE", "The guide is too long to split in one go. Split it into smaller projects or use the heading parser.");

  const text = response.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")?.text;
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // fall through to the schema error below
  }
  const parsed = resultSchema.safeParse(json);
  if (!parsed.success) throw new AppError("BAD_STATE", "Claude returned an unexpected answer. Try again, or use the heading parser.");

  const tasks: ParsedTask[] = [];
  for (const chapter of parsed.data.chapters) {
    for (const t of chapter.tasks) {
      const content = sliceLines(input.markdown, t.startLine, t.endLine);
      if (!content) continue;
      tasks.push({
        chapter: chapter.title.trim() || null,
        title: t.title.trim().slice(0, 150) || "Untitled task",
        summary: (t.summary.trim() || summarize(content)).slice(0, 400),
        content,
        submissionHint: t.submissionHint?.trim().slice(0, 1000) || null,
        matchTaskId: t.matchTaskId,
      });
    }
  }
  if (tasks.length === 0) throw new AppError("BAD_STATE", "Claude found no tasks in this guide.");
  return tasks;
}
