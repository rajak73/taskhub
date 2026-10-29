/**
 * The in-app assistant (chatbot). Answers questions like "is Outlier's X
 * project live or upcoming?" from the catalog and — for members — their own
 * progress. It never sees other members' data.
 */
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { groqChat, type ChatTurn } from "@/server/ai/groq";
import { rateLimit } from "@/lib/rate-limit";
import { AppError } from "@/server/errors";
import { APP_NAME } from "@/lib/config";
import type { User } from "@/server/db/schema";
import { listMemberProgress } from "./progress";

const MAX_CONTEXT_CHARS = 24_000; // keeps requests well inside the free tier's limits

async function catalogContext(): Promise<string> {
  const platforms = await db.query.platforms.findMany({
    where: eq(schema.platforms.isActive, true),
    orderBy: [asc(schema.platforms.sortOrder), asc(schema.platforms.name)],
    with: {
      projects: {
        where: eq(schema.projects.isActive, true),
        orderBy: [asc(schema.projects.sortOrder), asc(schema.projects.name)],
        with: {
          tasks: {
            where: eq(schema.tasks.isPublished, true),
            orderBy: asc(schema.tasks.position),
            columns: { position: true, title: true, chapter: true },
          },
        },
      },
    },
  });
  const lines: string[] = [];
  for (const p of platforms) {
    lines.push(`PLATFORM ${p.name}${p.websiteUrl ? ` (${p.websiteUrl})` : ""}: ${p.description}`);
    if (p.projects.length === 0) lines.push("  (no projects added yet)");
    for (const pr of p.projects) {
      lines.push(`  PROJECT ${pr.name} — status ${pr.status} — ${pr.tasks.length} tasks: ${pr.description}`);
      for (const t of pr.tasks) lines.push(`    Task ${t.position}${t.chapter ? ` [${t.chapter}]` : ""}: ${t.title}`);
    }
  }
  return lines.join("\n");
}

async function progressContext(user: User): Promise<string> {
  if (user.role !== "MEMBER") return "The user is an admin (no personal task progress).";
  const rows = await listMemberProgress(user.id);
  if (rows.length === 0) return "The user hasn't started any tasks yet.";
  return rows
    .slice(0, 60)
    .map((r) => `${r.platformName} / ${r.projectName} / Task ${r.taskPosition} ${r.taskTitle}: ${r.status}`)
    .join("\n");
}

export async function askAssistant(user: User, turns: ChatTurn[]): Promise<string> {
  if (user.role === "MEMBER" && user.status !== "APPROVED") throw new AppError("FORBIDDEN", "Your account isn't approved yet.");
  if (!rateLimit(`assistant:${user.id}`, 20, 60_000).ok) throw new AppError("RATE_LIMITED", "Too many questions in a minute. Wait a bit.");

  const [catalog, progress] = await Promise.all([catalogContext(), progressContext(user)]);
  const system = `You are the assistant inside ${APP_NAME}, a personal tracker for AI-training platform work (platforms → projects → chapters → tasks).

Answer only from the data below. Project status meanings: LIVE = available now, UPCOMING = not started yet, PAUSED = on hold, ENDED = finished. If the data doesn't contain the answer, say you don't have that information yet and suggest checking the platform's website. Reply in the user's language (Hindi, Hinglish or English), briefly, using short lists where helpful. Never invent projects, dates or pay rates.

CATALOG
${catalog.slice(0, MAX_CONTEXT_CHARS)}

USER'S OWN TASK PROGRESS
${progress}`;

  return groqChat(system, turns.slice(-10));
}

