/**
 * Member ↔ admin-team messaging. One thread per member.
 * There is no way to address another member: a member can only ever post
 * into their own thread, and admins appear as "Support team".
 */
import { and, asc, desc, eq, gt, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { rateLimit } from "@/lib/rate-limit";
import { AppError, notFound } from "@/server/errors";
import type { User } from "@/server/db/schema";

async function ensureThread(memberId: string) {
  await db.insert(schema.threads).values({ memberId }).onConflictDoNothing();
  const thread = await db.query.threads.findFirst({ where: eq(schema.threads.memberId, memberId) });
  if (!thread) throw notFound("Conversation");
  return thread;
}

export type ThreadMessage = { id: string; body: string; createdAt: Date; fromAdmin: boolean; senderLabel: string };

/** Messages for display. `viewer` decides how senders are labelled. */
export async function getThreadMessages(memberId: string, viewer: "member" | "admin"): Promise<ThreadMessage[]> {
  const thread = await ensureThread(memberId);
  const rows = await db
    .select({
      id: schema.messages.id,
      body: schema.messages.body,
      createdAt: schema.messages.createdAt,
      senderRole: schema.users.role,
      senderName: schema.users.fullName,
    })
    .from(schema.messages)
    .innerJoin(schema.users, eq(schema.users.id, schema.messages.senderId))
    .where(eq(schema.messages.threadId, thread.id))
    .orderBy(asc(schema.messages.createdAt))
    .limit(500);

  await db
    .update(schema.threads)
    .set(viewer === "member" ? { memberReadAt: new Date() } : { adminReadAt: new Date() })
    .where(eq(schema.threads.id, thread.id));

  return rows.map((r) => {
    const fromAdmin = r.senderRole === "ADMIN";
    return {
      id: r.id,
      body: r.body,
      createdAt: r.createdAt,
      fromAdmin,
      // Members never see admin names; admins see which admin replied.
      senderLabel: fromAdmin ? (viewer === "admin" ? r.senderName : "Support team") : viewer === "admin" ? "Member" : "You",
    };
  });
}

export async function sendMessage(sender: User, memberId: string, body: string) {
  if (sender.role === "MEMBER" && sender.id !== memberId) throw new AppError("FORBIDDEN", "You can only message the support team.");
  const limit = rateLimit(`msg:${sender.id}`, 20, 60_000);
  if (!limit.ok) throw new AppError("RATE_LIMITED", "You're sending messages too fast. Wait a minute.");

  const thread = await ensureThread(memberId);
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.insert(schema.messages).values({ threadId: thread.id, senderId: sender.id, body, createdAt: now });
    await tx
      .update(schema.threads)
      .set({
        lastMessageAt: now,
        lastSenderRole: sender.role,
        ...(sender.role === "ADMIN" ? { adminReadAt: now } : { memberReadAt: now }),
      })
      .where(eq(schema.threads.id, thread.id));
  });
}

export async function memberUnreadCount(memberId: string): Promise<number> {
  const thread = await db.query.threads.findFirst({ where: eq(schema.threads.memberId, memberId) });
  if (!thread || thread.lastSenderRole !== "ADMIN") return 0;
  if (thread.memberReadAt && thread.memberReadAt >= thread.lastMessageAt) return 0;
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.messages)
    .innerJoin(schema.users, eq(schema.users.id, schema.messages.senderId))
    .where(
      and(
        eq(schema.messages.threadId, thread.id),
        eq(schema.users.role, "ADMIN"),
        thread.memberReadAt ? gt(schema.messages.createdAt, thread.memberReadAt) : undefined,
      ),
    );
  return n;
}

/** Threads where the member wrote last and admins haven't opened it since. */
const adminUnreadWhere = and(
  eq(schema.threads.lastSenderRole, "MEMBER"),
  or(isNull(schema.threads.adminReadAt), gt(schema.threads.lastMessageAt, schema.threads.adminReadAt)),
);

export async function adminUnreadThreadCount(): Promise<number> {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.threads).where(adminUnreadWhere);
  return n;
}

export async function adminListThreads() {
  return db
    .select({
      memberId: schema.users.id,
      memberName: schema.users.fullName,
      memberAlias: schema.users.alias,
      lastMessageAt: schema.threads.lastMessageAt,
      unread: sql<boolean>`(${adminUnreadWhere})`,
      lastBody: sql<string | null>`(select body from ${schema.messages} m where m.thread_id = ${schema.threads.id} order by m.created_at desc limit 1)`,
    })
    .from(schema.threads)
    .innerJoin(schema.users, eq(schema.users.id, schema.threads.memberId))
    .where(sql`exists (select 1 from ${schema.messages} m where m.thread_id = ${schema.threads.id})`)
    .orderBy(desc(schema.threads.lastMessageAt))
    .limit(200);
}
