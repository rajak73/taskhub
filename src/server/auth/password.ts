import bcrypt from "bcryptjs";

const ROUNDS = 12;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, ROUNDS);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

let dummy: Promise<string> | undefined;
/**
 * Compare against a throwaway hash when the email doesn't exist, so a login
 * attempt takes the same time either way (no account-existence leak).
 */
export async function burnPasswordCheck(plain: string): Promise<void> {
  dummy ??= bcrypt.hash("dummy-password-for-timing", ROUNDS);
  await bcrypt.compare(plain, await dummy);
}
