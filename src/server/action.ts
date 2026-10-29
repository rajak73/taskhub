import { unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { getCurrentUser } from "@/server/auth/session";
import { assertAuth, type AuthLevel } from "@/server/auth/guards";
import { isAppError } from "@/server/errors";
import { formDataToObject } from "@/lib/validation";
import type { User } from "@/server/db/schema";

/**
 * The single way server actions are written in this codebase:
 *
 *   export const saveThing = action({
 *     auth: "admin",
 *     input: z.object({ name: zText() }),
 *     handler: async (input, { user }) => { ...; return { message: "Saved" } },
 *   });
 *
 * It handles auth, FormData parsing, validation (with per-field errors),
 * known errors (AppError) and unexpected errors in one place, and returns
 * a uniform `ActionState` that <ActionForm> knows how to display.
 */
export type ActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Extra values a handler hands back to its own form (e.g. a one-time password to show). */
  data?: Record<string, string>;
  /** Changes on every submit so forms can react (reset, toast) even with the same message. */
  at?: number;
} | null;

type HandlerResult = { message?: string; data?: Record<string, string> } | void;

type Ctx<L extends AuthLevel> = { user: L extends "public" ? User | null : User };

export function action<S extends z.ZodTypeAny, L extends AuthLevel>(opts: {
  auth: L;
  input: S;
  handler: (input: z.infer<S>, ctx: Ctx<L>) => Promise<HandlerResult>;
}) {
  return async function run(_prev: ActionState, formData: FormData): Promise<ActionState> {
    try {
      const user = await getCurrentUser();
      assertAuth(user, opts.auth);

      const parsed = opts.input.safeParse(formDataToObject(formData));
      if (!parsed.success) {
        const fieldErrors: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const key = issue.path.join(".") || "_form";
          fieldErrors[key] ??= issue.message;
        }
        return { ok: false, message: "Please fix the highlighted fields.", fieldErrors, at: Date.now() };
      }

      const result = await opts.handler(parsed.data, { user } as Ctx<L>);
      // Refresh server-rendered data on the current screen. Pages here are
      // per-user and dynamic, so a full refresh is cheap and always correct.
      revalidatePath("/", "layout");
      return { ok: true, message: result?.message, data: result?.data, at: Date.now() };
    } catch (err) {
      unstable_rethrow(err); // let redirect()/notFound() through
      if (isAppError(err)) {
        return { ok: false, message: err.message, fieldErrors: err.fieldErrors, at: Date.now() };
      }
      console.error("[action] unexpected error", err);
      return { ok: false, message: "Something went wrong. Please try again.", at: Date.now() };
    }
  };
}
