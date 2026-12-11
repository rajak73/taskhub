/**
 * Account lifecycle for members: apply (name, email, WhatsApp) → the admin
 * reviews, then issues a login ID + temporary password → first login sets
 * their own password.
 */
import { eq, or } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { createAlias } from "@/lib/ids";
import { hashPassword, verifyPassword, burnPasswordCheck } from "@/server/auth/password";
import { AppError, badState, conflict } from "@/server/errors";
import { audit } from "@/server/audit";
import type { User } from "@/server/db/schema";
import { checkDeviceOnSignup, logLoginEvent, type ClientDevice } from "./devices";

/**
 * Sign-up is only an application: no password yet. Re-applying with the same
 * email while still pending changes nothing: the form is unauthenticated, so
 * letting it overwrite the name / WhatsApp number would let anyone who knows an
 * applicant's email redirect the team's contact to themselves. The caller still
 * shows the usual "application received" message, so the form doesn't reveal
 * which emails have applied.
 */
export async function registerApplicant(input: { fullName: string; email: string; whatsapp: string }, device: ClientDevice): Promise<User> {
  await checkDeviceOnSignup(device, input.email);

  const existing = await db.query.users.findFirst({ where: eq(schema.users.email, input.email) });
  if (existing) {
    if (existing.role === "MEMBER" && existing.status === "PENDING_REVIEW" && !existing.passwordHash) {
      await audit({ action: "user.reapplied", targetType: "user", targetId: existing.id });
      return existing;
    }
    throw new AppError("CONFLICT", "This email is already registered.", { email: "Already registered — log in with the ID our team sent you." });
  }

  // Alias collisions are extremely rare; retry a few times just in case.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const [user] = await db
        .insert(schema.users)
        .values({
          fullName: input.fullName,
          email: input.email,
          whatsapp: input.whatsapp,
          passwordHash: null,
          status: "PENDING_REVIEW",
          alias: createAlias(),
        })
        .returning();
      await audit({ actorId: user.id, action: "user.registered", targetType: "user", targetId: user.id });
      return user;
    } catch (err) {
      if (isUniqueViolation(err, "users_alias_unique")) continue;
      if (isUniqueViolation(err, "users_email_unique")) throw conflict("This email is already registered.");
      throw err;
    }
  }
  throw new Error("Could not generate a unique alias");
}

const WRONG = "Wrong login ID / email or password.";

/** Log in with email or the admin-issued login ID. Device rules are applied afterwards by the caller. */
export async function authenticate(input: { identifier: string; password: string }): Promise<User> {
  const id = input.identifier.trim().toLowerCase();
  const user = await db.query.users.findFirst({ where: or(eq(schema.users.email, id), eq(schema.users.loginId, id)) });
  if (!user?.passwordHash) {
    await burnPasswordCheck(input.password);
    await logLoginEvent({ userId: user?.id, identifier: id, outcome: "BAD_PASSWORD" });
    throw new AppError("UNAUTHENTICATED", WRONG);
  }
  const ok = await verifyPassword(input.password, user.passwordHash);
  if (!ok) {
    await audit({ actorId: user.id, action: "user.login_failed", targetType: "user", targetId: user.id });
    await logLoginEvent({ userId: user.id, identifier: id, outcome: "BAD_PASSWORD" });
    throw new AppError("UNAUTHENTICATED", WRONG);
  }
  if (user.status === "SUSPENDED") throw new AppError("FORBIDDEN", "This account is suspended. Contact the admin.");
  if (user.status === "LOCKED") {
    await logLoginEvent({ userId: user.id, identifier: id, outcome: "LOCKED" });
    throw new AppError("FORBIDDEN", user.statusReason ?? "Your account is locked. Our team will contact you on WhatsApp.");
  }
  await audit({ actorId: user.id, action: "user.login", targetType: "user", targetId: user.id });
  return user;
}

export async function changePassword(user: User, input: { currentPassword: string; newPassword: string }): Promise<void> {
  if (!user.passwordHash || !(await verifyPassword(input.currentPassword, user.passwordHash))) {
    throw new AppError("VALIDATION", "Current password is wrong.", { currentPassword: "Wrong password" });
  }
  if (input.currentPassword === input.newPassword) {
    throw new AppError("VALIDATION", "Pick a new password.", { newPassword: "Must be different from the current one" });
  }
  await db
    .update(schema.users)
    .set({ passwordHash: await hashPassword(input.newPassword), mustChangePassword: false })
    .where(eq(schema.users.id, user.id));
  await audit({ actorId: user.id, action: "member.password_changed", targetType: "user", targetId: user.id });
}

export type OnboardingInput = {
  phone: string;
  whatsapp?: string;
  city?: string;
  education: string;
  skills: string[];
  experience: string;
  interestedPlatformIds: string[];
  hoursPerWeek: number;
  howHeard?: string;
  agreedToTerms: boolean;
};

export async function getOnboardingProfile(userId: string) {
  return db.query.onboardingProfiles.findFirst({ where: eq(schema.onboardingProfiles.userId, userId) });
}

/** Legacy long application form (kept for accounts created before the simple sign-up). */
export async function submitOnboarding(user: User, input: OnboardingInput): Promise<void> {
  if (user.status !== "PENDING_FORM" && user.status !== "PENDING_REVIEW") {
    throw badState("Your application has already been reviewed.");
  }
  if (!input.agreedToTerms) {
    throw new AppError("VALIDATION", "Please accept the terms.", { agreedToTerms: "Required" });
  }

  const values = {
    phone: input.phone,
    whatsapp: input.whatsapp ?? null,
    city: input.city ?? null,
    education: input.education,
    skills: input.skills,
    experience: input.experience,
    interestedPlatformIds: input.interestedPlatformIds,
    hoursPerWeek: input.hoursPerWeek,
    howHeard: input.howHeard ?? null,
    agreedToTerms: input.agreedToTerms,
  };

  await db.transaction(async (tx) => {
    await tx
      .insert(schema.onboardingProfiles)
      .values({ userId: user.id, ...values })
      .onConflictDoUpdate({ target: schema.onboardingProfiles.userId, set: values });
    if (user.status === "PENDING_FORM") {
      await tx.update(schema.users).set({ status: "PENDING_REVIEW" }).where(eq(schema.users.id, user.id));
    }
    await audit({ actorId: user.id, action: "onboarding.submitted", targetType: "user", targetId: user.id }, tx);
  });
}

export function isUniqueViolation(err: unknown, constraint?: string): boolean {
  const e = err as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } };
  const pg = e?.code ? e : e?.cause;
  return pg?.code === "23505" && (!constraint || pg.constraint === constraint);
}
