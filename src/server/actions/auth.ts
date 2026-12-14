"use server";

import { redirect } from "next/navigation";
import { action } from "@/server/action";
import { AppError } from "@/server/errors";
import { rateLimit } from "@/lib/rate-limit";
import { changePasswordInput, loginInput, onboardingInput, platformRequestInput, signupInput } from "@/server/schemas";
import { createSession, destroyCurrentSession, destroyOtherSessionsFor } from "@/server/auth/session";
import { clientIp } from "@/server/client-ip";
import { homeFor } from "@/server/auth/guards";
import { authenticate, changePassword, registerApplicant, submitOnboarding } from "@/server/services/accounts";
import { checkDeviceOnLogin } from "@/server/services/devices";
import { createPlatformRequest } from "@/server/services/catalog";

async function clientKey(prefix: string) {
  return `${prefix}:${await clientIp()}`;
}

/** Sign-up is an application only; the form shows a "team will connect you" popup on success. */
export const signupAction = action({
  auth: "public",
  input: signupInput,
  handler: async (input) => {
    if (!rateLimit(await clientKey("signup"), 5, 60 * 60_000).ok) {
      throw new AppError("RATE_LIMITED", "Too many sign-ups from this network. Try later.");
    }
    await registerApplicant(
      { fullName: input.fullName, email: input.email, whatsapp: input.whatsapp },
      { deviceKey: input.deviceKey, fingerprint: input.fingerprint, details: input.deviceDetails },
    );
    return { message: "Application received." };
  },
});

export const loginAction = action({
  auth: "public",
  input: loginInput,
  handler: async (input) => {
    const ipOk = rateLimit(await clientKey("login"), 20, 15 * 60_000).ok;
    const idOk = rateLimit(`login:${input.identifier.trim().toLowerCase()}`, 8, 15 * 60_000).ok;
    if (!ipOk || !idOk) throw new AppError("RATE_LIMITED", "Too many attempts. Wait 15 minutes and try again.");
    const user = await authenticate(input);
    const deviceId = await checkDeviceOnLogin(user, { deviceKey: input.deviceKey, fingerprint: input.fingerprint, details: input.deviceDetails });
    await createSession(user.id, deviceId);
    redirect(homeFor(user));
  },
});

export const changePasswordAction = action({
  auth: "user",
  input: changePasswordInput,
  handler: async (input, { user }) => {
    await changePassword(user, input);
    await destroyOtherSessionsFor(user.id); // a new password signs out every other browser
    redirect(homeFor({ ...user, mustChangePassword: false }));
  },
});

/** Home page "my platform isn't listed" box. */
export const platformRequestAction = action({
  auth: "public",
  input: platformRequestInput,
  handler: async (input) => {
    if (!rateLimit(await clientKey("platform-request"), 5, 60 * 60_000).ok) {
      throw new AppError("RATE_LIMITED", "Too many requests from this network. Try later.");
    }
    await createPlatformRequest(input);
    return { message: "Thanks! We'll add it and let you know." };
  },
});

export async function logoutAction() {
  await destroyCurrentSession();
  redirect("/login");
}

export const onboardingAction = action({
  auth: "member",
  input: onboardingInput,
  handler: async (input, { user }) => {
    await submitOnboarding(user, input);
    redirect("/pending");
  },
});
