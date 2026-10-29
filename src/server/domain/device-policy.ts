/**
 * Pure rules for "one account ↔ one device" (Outlier-style). No database —
 * fully unit-tested. The devices service loads the facts and applies the
 * outcome.
 */
import type { DeviceAccess } from "@/server/db/schema";

export type DeviceFacts = {
  isAdmin: boolean;
  /** This browser's device is banned (by its id). */
  deviceBanned: boolean;
  /** Its fingerprint matches a banned device (storage may have been cleared). */
  fingerprintMatchesBanned: boolean;
  /** This user's link to this device, if any. */
  linkStatus: DeviceAccess | null;
  /** This user has an ACTIVE link to some other device. */
  hasOtherActiveDevice: boolean;
  /** Another account has an ACTIVE link to this device. */
  usedByOtherAccount: boolean;
};

export type LoginOutcome =
  | "ALLOW" // known, active device (or an admin)
  | "BIND" // first device for this account → becomes its device
  | "DEVICE_BANNED" // banned device → this account gets suspended too
  | "BANNED_LOOKALIKE" // looks like a banned device → lock for the admin to check
  | "DEVICE_BLOCKED" // admin blocked this device for this account
  | "NEW_DEVICE" // account already has a device → lock account, admin decides
  | "SHARED_DEVICE"; // device belongs to another account → lock, admin decides

/** Outcomes that let the login go ahead. */
export const ALLOWED_OUTCOMES: ReadonlySet<LoginOutcome> = new Set(["ALLOW", "BIND"]);
/** Outcomes that lock the account until the admin picks a device. */
export const LOCKING_OUTCOMES: ReadonlySet<LoginOutcome> = new Set(["NEW_DEVICE", "SHARED_DEVICE", "BANNED_LOOKALIKE"]);

export function decideLogin(f: DeviceFacts): LoginOutcome {
  // Admins are never device-locked (otherwise nobody could unlock anyone).
  if (f.isAdmin) return "ALLOW";
  if (f.deviceBanned) return "DEVICE_BANNED";
  if (f.linkStatus === "BLOCKED") return "DEVICE_BLOCKED";
  if (f.fingerprintMatchesBanned) return "BANNED_LOOKALIKE";
  if (f.linkStatus === "ACTIVE") return "ALLOW";
  if (f.usedByOtherAccount) return "SHARED_DEVICE";
  if (f.hasOtherActiveDevice || f.linkStatus === "PENDING") return "NEW_DEVICE";
  return "BIND";
}

export const OUTCOME_MESSAGE: Record<LoginOutcome, string> = {
  ALLOW: "",
  BIND: "",
  DEVICE_BANNED: "This device is banned, so accounts can't be used on it. Contact support.",
  BANNED_LOOKALIKE: "Your account is locked for a security check. Our team will contact you on WhatsApp.",
  DEVICE_BLOCKED: "This device is blocked for your account. Log in from your registered device or contact support.",
  NEW_DEVICE: "Your account is locked: a login from a new device was detected. Our team will contact you on WhatsApp.",
  SHARED_DEVICE: "Your account is locked: this device is already used by another account. Our team will contact you on WhatsApp.",
};

/** Short "Chrome on macOS" style label from a user-agent string. */
export function deviceLabel(userAgent: string | null | undefined): string {
  const ua = userAgent ?? "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "Browser";
  const os = /iPhone|iPad|iPod/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Mac OS X|Macintosh/.test(ua)
        ? "macOS"
        : /Windows/.test(ua)
          ? "Windows"
          : /Linux/.test(ua)
            ? "Linux"
            : "unknown OS";
  return `${browser} on ${os}`;
}
