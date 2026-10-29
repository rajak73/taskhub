/**
 * Input schemas for every server action. Kept apart from the "use server"
 * files (which may only export async functions) and reusable anywhere.
 */
import { z } from "zod";
import {
  zCheckbox,
  zDate,
  zEmail,
  zId,
  zInt,
  zOptionalPhone,
  zOptionalText,
  zPassword,
  zPhone,
  zStringList,
  zText,
  zUrl,
} from "@/lib/validation";
import { accountStatusEnum, contactChannelEnum, projectStatusEnum } from "@/server/db/schema";

const zOptionalId = z.preprocess((v) => (v === "" ? undefined : v), zId.optional());

// ------------------------------------------------------------------ auth

/** Hidden fields every login/sign-up form sends (components/shared/device-fields.tsx). */
const deviceFields = {
  deviceKey: z.preprocess((v) => (v === "" ? undefined : v), z.string().regex(/^[A-Za-z0-9-]{16,64}$/).optional()),
  fingerprint: z.preprocess((v) => (v === "" ? undefined : v), z.string().regex(/^[a-f0-9]{64}$/).optional()),
  deviceDetails: z.preprocess((v) => {
    if (typeof v !== "string" || v === "" || v.length > 2000) return undefined;
    try {
      const parsed = JSON.parse(v);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : undefined;
    } catch {
      return undefined;
    }
  }, z.record(z.unknown()).optional()),
};

export const signupInput = z.object({
  fullName: zText(2, 80),
  email: zEmail,
  whatsapp: zPhone,
  ...deviceFields,
});

export const loginInput = z.object({
  identifier: z.string().trim().toLowerCase().min(1, "Required").max(200),
  password: z.string().min(1, "Required"),
  ...deviceFields,
});

export const changePasswordInput = z
  .object({
    currentPassword: z.string().min(1, "Required"),
    newPassword: zPassword,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords don't match" });

export const platformRequestInput = z.object({
  platformName: zText(2, 80),
  projectName: zOptionalText(120),
  contactName: zOptionalText(80),
  contact: zOptionalText(120),
  note: zOptionalText(500),
});

export const onboardingInput = z.object({
  phone: zPhone,
  whatsapp: zOptionalPhone,
  city: zOptionalText(80),
  education: zText(2, 200),
  skills: zStringList(20).refine((v) => v.length > 0, "Add at least one skill"),
  experience: zText(10, 2000),
  interestedPlatformIds: zStringList(30),
  hoursPerWeek: zInt(1, 80),
  howHeard: zOptionalText(200),
  agreedToTerms: zCheckbox,
});

// ------------------------------------------------------------------ member

export const projectIdInput = z.object({ projectId: zId });
export const taskIdInput = z.object({ taskId: zId });
export const submitTaskInput = z.object({ taskId: zId, submission: zText(10, 5000) });
export const planIdInput = z.object({ planId: zId });
export const subscriptionIdInput = z.object({ subscriptionId: zId });
export const mockPaymentInput = z.object({ subscriptionId: z.string().min(1), outcome: z.enum(["success", "failure"]) });
export const razorpayConfirmInput = z.object({
  razorpay_payment_id: z.string().min(1),
  razorpay_subscription_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});
export const messageInput = z.object({ body: zText(1, 2000) });
export const assistantInput = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(2000) }))
    .min(1)
    .max(20),
});

// ------------------------------------------------------------------ admin

export const memberIdInput = z.object({ memberId: zId });
export const memberDeviceInput = z.object({ memberId: zId, deviceId: zId });
export const banDeviceInput = z.object({ deviceId: zId, reason: zText(3, 300) });
export const deviceIdInput = z.object({ deviceId: zId });
export const platformRequestUpdateInput = z.object({ requestId: zId, status: z.enum(["DONE", "DISMISSED", "NEW"]) });
export const settingsInput = z.object({
  paymentsEnabled: zCheckbox,
  acceptanceRate: zText(1, 20),
  supportWhatsapp: z.preprocess((v) => (typeof v === "string" ? v.replace(/\D/g, "") : v), z.string().max(15)),
});
export const guideImportIdInput = z.object({ importId: zId });
export const deleteCatalogInput = z.object({
  id: zId,
  confirm: z.literal("DELETE", { errorMap: () => ({ message: "Type DELETE to confirm" }) }),
});

export const changeStatusInput = z.object({
  memberId: zId,
  to: z.enum(accountStatusEnum.enumValues),
  reason: zOptionalText(500),
});
export const logContactInput = z.object({ memberId: zId, channel: z.enum(contactChannelEnum.enumValues), note: zText(2, 2000) });
export const grantTaskInput = z.object({ memberId: zId, taskId: zId, reason: zOptionalText(300), expiresAt: zDate });
export const grantIdInput = z.object({ grantId: zId });
export const adminMessageInput = z.object({ memberId: zId, body: zText(1, 2000) });

export const platformInput = z.object({
  id: zOptionalId,
  name: zText(2, 80),
  slug: zOptionalText(60),
  description: zText(5, 1000),
  websiteUrl: zUrl,
  isActive: zCheckbox,
  sortOrder: zInt(0, 9999).default(0),
});

export const projectInput = z.object({
  id: zOptionalId,
  platformId: zId,
  name: zText(2, 100),
  slug: zOptionalText(60),
  description: zText(5, 2000),
  status: z.enum(projectStatusEnum.enumValues),
  /** Rupees in the form, stored as paise. Empty = free. */
  priceRupees: z.preprocess((v) => (v === "" || v == null ? 0 : v), z.coerce.number().min(0, "Can't be negative").max(100_000)),
  isActive: zCheckbox,
  sortOrder: zInt(0, 9999).default(0),
});

export const importGuideInput = z.object({
  projectId: zId,
  markdown: zText(10, 300_000),
  engine: z.enum(["claude", "headings"]),
});

export const taskInput = z.object({
  id: zOptionalId,
  projectId: zId,
  title: zText(2, 150),
  summary: zText(5, 400),
  content: zText(10, 50_000),
  submissionHint: zOptionalText(1000),
  isFree: zCheckbox,
  isPublished: zCheckbox,
});

export const moveTaskInput = z.object({ taskId: zId, direction: z.enum(["up", "down"]) });

export const deleteTaskInput = z.object({
  taskId: zId,
  confirm: z.literal("DELETE", { errorMap: () => ({ message: "Type DELETE to confirm" }) }),
});

export const reviewInput = z
  .object({
    progressId: zId,
    decision: z.enum(["COMPLETED", "CHANGES_REQUESTED"]),
    feedback: zOptionalText(3000),
  })
  .refine((v) => v.decision === "COMPLETED" || Boolean(v.feedback), {
    path: ["feedback"],
    message: "Tell the member what to change",
  });

export const planInput = z.object({
  id: zOptionalId,
  code: z.string().trim().regex(/^[a-z0-9-]{2,30}$/, "Lowercase letters, numbers, dashes"),
  name: zText(2, 60),
  description: zText(2, 300),
  amountRupees: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().positive("Must be more than 0").max(1_000_000)),
  intervalMonths: zInt(1, 12),
  providerPlanId: zOptionalText(100),
  isActive: zCheckbox,
});
