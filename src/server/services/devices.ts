/**
 * One account ↔ one device. Recognises the browser a login/sign-up comes
 * from, applies the rules in `domain/device-policy.ts`, and gives the admin
 * the tools to resolve conflicts (allow / block / ban).
 */
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { and, desc, eq, gt, inArray, isNotNull, ne, notExists, or, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/server/db";
import { audit } from "@/server/audit";
import { destroyAllSessionsFor } from "@/server/auth/session";
import { AppError, notFound } from "@/server/errors";
import { decideLogin, deviceLabel, LOCKING_OUTCOMES, OUTCOME_MESSAGE, type LoginOutcome } from "@/server/domain/device-policy";
import type { User } from "@/server/db/schema";
import { clientIpFromHeaders } from "@/lib/client-ip";
import { env } from "@/server/env";

/** What the browser sends with login/sign-up (see components/shared/device-fields.tsx). */
export type ClientDevice = { deviceKey?: string; fingerprint?: string; details?: Record<string, unknown> };

const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

export async function requestMeta() {
  try {
    const h = await headers();
    return {
      ip: clientIpFromHeaders(h, env().TRUSTED_PROXY_HOPS),
      userAgent: h.get("user-agent")?.slice(0, 400) ?? null,
    };
  } catch {
    return { ip: "local", userAgent: null }; // outside a request (scripts)
  }
}

/**
 * Finds (or creates) the device row for this browser. If its id was lost
 * (cleared storage, Safari's 7-day limit) but the fingerprint matches a device
 * this user already has, that device is re-used and re-keyed, so it doesn't look
 * like a new laptop. Fingerprints alone aren't unique (two phones of the same
 * model can match), so the match also needs the same IP or no live session on
 * that device. Requiring the IP alone would lock out phone users, whose IP changes.
 */
async function resolveDevice(tx: Tx, client: Required<Pick<ClientDevice, "deviceKey">> & ClientDevice, userId: string | null) {
  const meta = await requestMeta();
  const keyHash = hashKey(client.deviceKey);
  const seen = { lastIp: meta.ip, lastSeenAt: new Date(), userAgent: meta.userAgent, label: deviceLabel(meta.userAgent) };

  let device = await tx.query.devices.findFirst({ where: eq(schema.devices.keyHash, keyHash) });
  if (!device && client.fingerprint && userId) {
    const [match] = await tx
      .select({ device: schema.devices })
      .from(schema.devices)
      .innerJoin(schema.userDevices, eq(schema.userDevices.deviceId, schema.devices.id))
      .where(
        and(
          eq(schema.userDevices.userId, userId),
          eq(schema.devices.fingerprint, client.fingerprint),
          or(
            eq(schema.devices.lastIp, meta.ip),
            eq(schema.devices.firstIp, meta.ip),
            notExists(
              tx
                .select({ id: schema.sessions.id })
                .from(schema.sessions)
                .where(and(eq(schema.sessions.deviceId, schema.devices.id), gt(schema.sessions.expiresAt, new Date()))),
            ),
          ),
        ),
      )
      .limit(1);
    if (match) {
      [device] = await tx.update(schema.devices).set({ keyHash, ...seen }).where(eq(schema.devices.id, match.device.id)).returning();
    }
  }
  if (device) {
    [device] = await tx
      .update(schema.devices)
      .set({ ...seen, fingerprint: client.fingerprint ?? device.fingerprint, details: client.details ?? device.details })
      .where(eq(schema.devices.id, device.id))
      .returning();
    return device;
  }
  const [created] = await tx
    .insert(schema.devices)
    .values({ keyHash, fingerprint: client.fingerprint ?? null, details: client.details ?? null, firstIp: meta.ip, ...seen })
    .returning();
  return created;
}

async function fingerprintIsBanned(tx: Tx, fingerprint: string | undefined, deviceId: string) {
  if (!fingerprint) return false;
  const row = await tx.query.devices.findFirst({
    where: and(eq(schema.devices.fingerprint, fingerprint), isNotNull(schema.devices.bannedAt), ne(schema.devices.id, deviceId)),
    columns: { id: true },
  });
  return Boolean(row);
}

export async function logLoginEvent(entry: { userId?: string | null; deviceId?: string | null; identifier?: string; outcome: string }, tx: Tx = db) {
  const meta = await requestMeta();
  await tx.insert(schema.loginEvents).values({
    userId: entry.userId ?? null,
    deviceId: entry.deviceId ?? null,
    identifier: entry.identifier?.slice(0, 200) ?? null,
    outcome: entry.outcome,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });
}

/**
 * Runs after the password is verified. Returns the device id to tie the
 * session to, or throws with a message for the login form. Locking outcomes
 * lock the account and end every session (so both devices are blocked) until
 * the admin picks a device.
 */
export async function checkDeviceOnLogin(user: User, client: ClientDevice): Promise<string> {
  if (!client.deviceKey) {
    if (user.role === "ADMIN") return "";
    throw new AppError("BAD_STATE", "We couldn't verify this device. Refresh the page and try again (allow cookies/storage).");
  }
  const deviceKey = client.deviceKey;

  const result = await db.transaction(async (tx) => {
    const device = await resolveDevice(tx, { ...client, deviceKey }, user.id);
    if (user.role === "ADMIN") {
      await logLoginEvent({ userId: user.id, deviceId: device.id, outcome: "ALLOW" }, tx);
      return { outcome: "ALLOW" as LoginOutcome, deviceId: device.id };
    }

    const links = await tx.query.userDevices.findMany({ where: eq(schema.userDevices.userId, user.id) });
    const link = links.find((l) => l.deviceId === device.id) ?? null;
    const [other] = await tx
      .select({ id: schema.userDevices.id })
      .from(schema.userDevices)
      .innerJoin(schema.users, eq(schema.users.id, schema.userDevices.userId))
      .where(
        and(
          eq(schema.userDevices.deviceId, device.id),
          ne(schema.userDevices.userId, user.id),
          eq(schema.userDevices.status, "ACTIVE"),
          eq(schema.users.role, "MEMBER"),
        ),
      )
      .limit(1);

    const outcome = decideLogin({
      isAdmin: false,
      deviceBanned: Boolean(device.bannedAt),
      fingerprintMatchesBanned: await fingerprintIsBanned(tx, client.fingerprint, device.id),
      linkStatus: link?.status ?? null,
      hasOtherActiveDevice: links.some((l) => l.status === "ACTIVE" && l.deviceId !== device.id),
      usedByOtherAccount: Boolean(other),
    });

    const now = new Date();
    if (outcome === "ALLOW") {
      await tx.update(schema.userDevices).set({ lastLoginAt: now }).where(eq(schema.userDevices.id, link!.id));
    } else if (outcome === "BIND") {
      await tx
        .insert(schema.userDevices)
        .values({ userId: user.id, deviceId: device.id, status: "ACTIVE", lastLoginAt: now })
        .onConflictDoUpdate({ target: [schema.userDevices.userId, schema.userDevices.deviceId], set: { status: "ACTIVE", lastLoginAt: now } });
      await audit({ actorId: user.id, action: "device.bound", targetType: "device", targetId: device.id, meta: { label: device.label } }, tx);
    } else if (outcome === "DEVICE_BANNED") {
      await tx
        .update(schema.users)
        .set({ status: "SUSPENDED", statusReason: "Tried to use the account on a banned device." })
        .where(eq(schema.users.id, user.id));
      await audit({ actorId: user.id, action: "device.conflict", targetType: "user", targetId: user.id, meta: { outcome, deviceId: device.id } }, tx);
    } else if (LOCKING_OUTCOMES.has(outcome)) {
      if (!link) {
        await tx.insert(schema.userDevices).values({ userId: user.id, deviceId: device.id, status: "PENDING", lastLoginAt: now });
      }
      await tx
        .update(schema.users)
        .set({ status: "LOCKED", statusReason: OUTCOME_MESSAGE[outcome] })
        .where(and(eq(schema.users.id, user.id), or(eq(schema.users.status, "APPROVED"), eq(schema.users.status, "LOCKED"))));
      await audit({ actorId: user.id, action: "device.conflict", targetType: "user", targetId: user.id, meta: { outcome, deviceId: device.id } }, tx);
    }
    await logLoginEvent({ userId: user.id, deviceId: device.id, outcome }, tx);
    return { outcome, deviceId: device.id };
  });

  if (result.outcome === "ALLOW" || result.outcome === "BIND") return result.deviceId;
  if (result.outcome !== "DEVICE_BLOCKED") await destroyAllSessionsFor(user.id); // log out the other device too
  throw new AppError("FORBIDDEN", OUTCOME_MESSAGE[result.outcome]);
}

/** Sign-ups from a banned device (or a look-alike) are refused. Returns the device id to remember. */
export async function checkDeviceOnSignup(client: ClientDevice, email: string): Promise<string | null> {
  if (!client.deviceKey) return null;
  const deviceKey = client.deviceKey;
  const { device, banned } = await db.transaction(async (tx) => {
    const device = await resolveDevice(tx, { ...client, deviceKey }, null);
    const banned = Boolean(device.bannedAt) || (await fingerprintIsBanned(tx, client.fingerprint, device.id));
    await logLoginEvent({ deviceId: device.id, identifier: email, outcome: banned ? "SIGNUP_BLOCKED" : "SIGNUP" }, tx);
    return { device, banned };
  });
  if (banned) throw new AppError("FORBIDDEN", "Sign-ups aren't allowed from this device. Contact support.");
  return device.id;
}

// =========================================================== admin

export async function listMemberDevices(userId: string) {
  const rows = await db
    .select({ link: schema.userDevices, device: schema.devices })
    .from(schema.userDevices)
    .innerJoin(schema.devices, eq(schema.devices.id, schema.userDevices.deviceId))
    .where(eq(schema.userDevices.userId, userId))
    .orderBy(desc(schema.devices.lastSeenAt));
  if (rows.length === 0) return [];

  // Other member accounts seen on the same devices ("one device, one ID" check).
  const deviceIds = rows.map((r) => r.device.id);
  const shared = await db
    .select({ deviceId: schema.userDevices.deviceId, userId: schema.users.id, name: schema.users.fullName })
    .from(schema.userDevices)
    .innerJoin(schema.users, eq(schema.users.id, schema.userDevices.userId))
    .where(and(inArray(schema.userDevices.deviceId, deviceIds), ne(schema.userDevices.userId, userId), eq(schema.users.role, "MEMBER")));

  return rows.map((r) => ({ ...r, otherAccounts: shared.filter((s) => s.deviceId === r.device.id) }));
}

export async function listLoginEvents(filter: { userId?: string; limit?: number } = {}) {
  return db
    .select({
      id: schema.loginEvents.id,
      outcome: schema.loginEvents.outcome,
      ip: schema.loginEvents.ip,
      identifier: schema.loginEvents.identifier,
      createdAt: schema.loginEvents.createdAt,
      deviceLabel: schema.devices.label,
      deviceId: schema.loginEvents.deviceId,
      userId: schema.users.id,
      userName: schema.users.fullName,
    })
    .from(schema.loginEvents)
    .leftJoin(schema.devices, eq(schema.devices.id, schema.loginEvents.deviceId))
    .leftJoin(schema.users, eq(schema.users.id, schema.loginEvents.userId))
    .where(filter.userId ? eq(schema.loginEvents.userId, filter.userId) : undefined)
    .orderBy(desc(schema.loginEvents.createdAt))
    .limit(filter.limit ?? 30);
}

/** Security page: locked accounts, banned devices, recent device problems. */
export async function securityOverview() {
  const [locked, banned, events] = await Promise.all([
    db.query.users.findMany({
      where: and(eq(schema.users.role, "MEMBER"), eq(schema.users.status, "LOCKED")),
      columns: { id: true, fullName: true, email: true, statusReason: true, updatedAt: true },
    }),
    db.query.devices.findMany({ where: isNotNull(schema.devices.bannedAt), orderBy: desc(schema.devices.bannedAt) }),
    db
      .select({
        id: schema.loginEvents.id,
        outcome: schema.loginEvents.outcome,
        ip: schema.loginEvents.ip,
        identifier: schema.loginEvents.identifier,
        createdAt: schema.loginEvents.createdAt,
        deviceLabel: schema.devices.label,
        userId: schema.users.id,
        userName: schema.users.fullName,
      })
      .from(schema.loginEvents)
      .leftJoin(schema.devices, eq(schema.devices.id, schema.loginEvents.deviceId))
      .leftJoin(schema.users, eq(schema.users.id, schema.loginEvents.userId))
      .where(sql`${schema.loginEvents.outcome} not in ('ALLOW', 'BIND', 'SIGNUP')`)
      .orderBy(desc(schema.loginEvents.createdAt))
      .limit(50),
  ]);
  return { locked, banned, events };
}

export async function lockedMemberCount() {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.users)
    .where(and(eq(schema.users.role, "MEMBER"), eq(schema.users.status, "LOCKED")));
  return row?.n ?? 0;
}

async function getLink(userId: string, deviceId: string) {
  const link = await db.query.userDevices.findFirst({
    where: and(eq(schema.userDevices.userId, userId), eq(schema.userDevices.deviceId, deviceId)),
  });
  if (!link) throw notFound("Device");
  return link;
}

/** Keep this device, block every other device of the member, and unlock the account. */
export async function allowDevice(adminId: string, input: { memberId: string; deviceId: string }) {
  const link = await getLink(input.memberId, input.deviceId);
  const device = await db.query.devices.findFirst({ where: eq(schema.devices.id, input.deviceId) });
  if (device?.bannedAt) throw new AppError("BAD_STATE", "This device is banned. Unban it first.");
  await db.transaction(async (tx) => {
    await tx
      .update(schema.userDevices)
      .set({ status: "BLOCKED" })
      .where(and(eq(schema.userDevices.userId, input.memberId), ne(schema.userDevices.id, link.id), ne(schema.userDevices.status, "BLOCKED")));
    await tx.update(schema.userDevices).set({ status: "ACTIVE" }).where(eq(schema.userDevices.id, link.id));
    await tx
      .update(schema.users)
      .set({ status: "APPROVED", statusReason: null })
      .where(and(eq(schema.users.id, input.memberId), eq(schema.users.status, "LOCKED")));
    await audit({ actorId: adminId, action: "device.allowed", targetType: "user", targetId: input.memberId, meta: { deviceId: input.deviceId } }, tx);
  });
  await destroyAllSessionsFor(input.memberId); // fresh login on the chosen device
}

/** Block one device for this member. If it was their device, their next login binds a new one. */
export async function blockDevice(adminId: string, input: { memberId: string; deviceId: string }) {
  const link = await getLink(input.memberId, input.deviceId);
  await db.update(schema.userDevices).set({ status: "BLOCKED" }).where(eq(schema.userDevices.id, link.id));
  await db.delete(schema.sessions).where(and(eq(schema.sessions.userId, input.memberId), eq(schema.sessions.deviceId, input.deviceId)));
  await audit({ actorId: adminId, action: "device.blocked", targetType: "user", targetId: input.memberId, meta: { deviceId: input.deviceId } });
}

/**
 * Bans the device for everyone: every member account linked to it is
 * suspended and logged out, and future logins/sign-ups from it are refused.
 */
export async function banDevice(adminId: string, input: { deviceId: string; reason: string }) {
  const suspended = await db.transaction(async (tx) => {
    const [device] = await tx
      .update(schema.devices)
      .set({ bannedAt: new Date(), banReason: input.reason })
      .where(eq(schema.devices.id, input.deviceId))
      .returning();
    if (!device) throw notFound("Device");
    const members = await tx
      .select({ id: schema.users.id })
      .from(schema.userDevices)
      .innerJoin(schema.users, eq(schema.users.id, schema.userDevices.userId))
      .where(and(eq(schema.userDevices.deviceId, device.id), eq(schema.users.role, "MEMBER"), ne(schema.userDevices.status, "BLOCKED")));
    const ids = members.map((m) => m.id);
    if (ids.length) {
      await tx
        .update(schema.users)
        .set({ status: "SUSPENDED", statusReason: `Device banned: ${input.reason}` })
        .where(inArray(schema.users.id, ids));
      await tx.delete(schema.sessions).where(inArray(schema.sessions.userId, ids));
    }
    await tx.delete(schema.sessions).where(eq(schema.sessions.deviceId, device.id));
    await audit({ actorId: adminId, action: "device.banned", targetType: "device", targetId: device.id, meta: { reason: input.reason, suspended: ids } }, tx);
    return ids.length;
  });
  return suspended;
}

/** Lifts the device ban. Suspended accounts stay suspended until the admin re-approves them. */
export async function unbanDevice(adminId: string, deviceId: string) {
  const [device] = await db.update(schema.devices).set({ bannedAt: null, banReason: null }).where(eq(schema.devices.id, deviceId)).returning();
  if (!device) throw notFound("Device");
  await audit({ actorId: adminId, action: "device.unbanned", targetType: "device", targetId: deviceId });
}
