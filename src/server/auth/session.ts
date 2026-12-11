import { cookies, headers } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { and, eq, gt, ne } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { env } from "@/server/env";
import type { User } from "@/server/db/schema";

export const SESSION_COOKIE = "th_session";
const SESSION_DAYS = 14;

function secretKey() {
  return new TextEncoder().encode(env().AUTH_SECRET);
}

/**
 * Sessions live in the database (revocable); the cookie only carries a
 * signed session id. Suspending a user deletes their sessions instantly.
 */
export async function createSession(userId: string, deviceId?: string | null): Promise<void> {
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const userAgent = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
  const [row] = await db
    .insert(schema.sessions)
    .values({ userId, expiresAt, userAgent, deviceId: deviceId || null })
    .returning({ id: schema.sessions.id });

  const token = await new SignJWT({ sid: row.id })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(secretKey());

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env().NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

async function readSessionId(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    return typeof payload.sid === "string" ? payload.sid : null;
  } catch {
    return null;
  }
}

/** The logged-in user, or null. Never throws. */
export async function getCurrentUser(): Promise<User | null> {
  const sid = await readSessionId();
  if (!sid) return null;
  const rows = await db
    .select({ user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, sid), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  return rows[0]?.user ?? null;
}

export async function destroyCurrentSession(): Promise<void> {
  const sid = await readSessionId();
  if (sid) await db.delete(schema.sessions).where(eq(schema.sessions.id, sid));
  (await cookies()).delete(SESSION_COOKIE);
}

export async function destroyAllSessionsFor(userId: string): Promise<void> {
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
}

/** Signs the user out everywhere except this browser (e.g. after a password change). */
export async function destroyOtherSessionsFor(userId: string): Promise<void> {
  const sid = await readSessionId();
  await db
    .delete(schema.sessions)
    .where(sid ? and(eq(schema.sessions.userId, userId), ne(schema.sessions.id, sid)) : eq(schema.sessions.userId, userId));
}
