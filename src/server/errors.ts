/**
 * One error type for the whole server. Services throw AppError; the action
 * wrapper and route handlers turn it into a user-facing message. Anything
 * else is treated as an unexpected bug and logged, never shown to users.
 */
export type ErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "CONFLICT"
  | "PAYMENT_REQUIRED"
  | "RATE_LIMITED"
  | "BAD_STATE";

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound = (what = "Resource") => new AppError("NOT_FOUND", `${what} not found.`);
export const forbidden = (msg = "You don't have access to this.") => new AppError("FORBIDDEN", msg);
export const conflict = (msg: string) => new AppError("CONFLICT", msg);
export const badState = (msg: string) => new AppError("BAD_STATE", msg);

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError;
}
