import { randomBytes } from "node:crypto";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
const ALIAS_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I confusion

function randomString(length: number, alphabet: string): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

/** Sortable-enough, URL-safe primary key: time prefix + randomness. */
export function createId(): string {
  return Date.now().toString(36) + randomString(14, ALPHABET);
}

/** Anonymous public handle shown instead of a member's real name. */
export function createAlias(): string {
  return `Member-${randomString(5, ALIAS_ALPHABET)}`;
}

/** Turns "Project Alpha 2!" into "project-alpha-2". */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Login ID the admin issues, e.g. "rahul4821" (first name + 4 digits). */
export function createLoginId(fullName: string): string {
  const base = fullName.toLowerCase().split(/\s+/)[0]?.replace(/[^a-z]/g, "").slice(0, 12) || "member";
  return `${base}${randomString(4, "0123456789")}`;
}

/** Temporary password: 10 easy-to-read characters, always with letters and digits. */
export function createTempPassword(): string {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  return randomString(4, letters) + randomString(3, digits) + randomString(3, letters);
}
