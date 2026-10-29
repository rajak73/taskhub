import { redirect } from "next/navigation";
import { getCurrentUser } from "./session";
import { AppError } from "@/server/errors";
import type { User } from "@/server/db/schema";

/**
 * Two flavours of every guard:
 *  - `requireX()`      → for pages/layouts: redirects to the right screen.
 *  - `assertX(user)`   → for actions/services: throws AppError.
 * Both share the same rules (`homeFor`) so they can never disagree.
 */

/** Where a user belongs given their role and status. */
export function homeFor(user: Pick<User, "role" | "status" | "mustChangePassword">): string {
  if (user.role === "ADMIN") return "/admin";
  switch (user.status) {
    case "PENDING_FORM":
      return "/onboarding";
    case "APPROVED":
      return user.mustChangePassword ? "/change-password" : "/app";
    default:
      return "/pending";
  }
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect(homeFor(user));
  return user;
}

export async function requireApprovedMember(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "MEMBER" || user.status !== "APPROVED" || user.mustChangePassword) redirect(homeFor(user));
  return user;
}

// ----- throwing variants (used by the action wrapper)

export type AuthLevel = "public" | "user" | "member" | "approved" | "admin";

export function assertAuth(user: User | null, level: AuthLevel): asserts user is User {
  if (level === "public") return;
  if (!user) throw new AppError("UNAUTHENTICATED", "Please log in again.");
  if (level === "admin" && user.role !== "ADMIN") throw new AppError("FORBIDDEN", "Admins only.");
  if (level === "member" && user.role !== "MEMBER") throw new AppError("FORBIDDEN", "Members only.");
  if (level === "approved" && (user.role !== "MEMBER" || user.status !== "APPROVED" || user.mustChangePassword)) {
    throw new AppError("FORBIDDEN", "Your account isn't approved yet.");
  }
}
