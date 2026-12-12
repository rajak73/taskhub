import { z } from "zod";
import "./zod-messages";

/**
 * Reusable field schemas for HTML form input. Browsers send everything as
 * strings ("" for empty, "on" for checked boxes), so these normalise once
 * here instead of in every form.
 */

const emptyToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

export const zText = (min = 1, max = 200) =>
  z.string().trim().min(min, min === 1 ? "Required" : `At least ${min} characters`).max(max, `At most ${max} characters`);

export const zOptionalText = (max = 2000) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

export const zEmail = z.string().trim().toLowerCase().email("Enter a valid email");

export const zPassword = z
  .string()
  .min(8, "At least 8 characters")
  .max(128)
  .regex(/[A-Za-z]/, "Include a letter")
  .regex(/[0-9]/, "Include a number");

/** Indian mobile: optional +91, 10 digits starting 6-9. */
export const zPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^(\+91)?[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"));

export const zOptionalPhone = z.preprocess(emptyToUndefined, zPhone.optional());

export const zInt = (min: number, max: number) =>
  z.preprocess(emptyToUndefined, z.coerce.number({ error: (issue) => (issue.code === "invalid_type" ? "Enter a number" : undefined) }).int().min(min).max(max));

export const zCheckbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

/** Tag inputs / browser extensions sometimes send `[{"name":"cpp"}, …]` or `["cpp", …]` instead of "cpp, …". */
function parseJsonList(v: string): unknown[] | null {
  const t = v.trim();
  if (!t.startsWith("[")) return null;
  try {
    const parsed = JSON.parse(t);
    if (!Array.isArray(parsed)) return null;
    return parsed.map((x) => (x && typeof x === "object" ? ((x as Record<string, unknown>).value ?? (x as Record<string, unknown>).name ?? "") : x));
  } catch {
    return null;
  }
}

/** Accepts a repeated form field, a single value, a comma-separated string, or a JSON list of tags. */
export const zStringList = (max = 30) =>
  z.preprocess((v) => {
    const arr = Array.isArray(v) ? v : typeof v === "string" ? (parseJsonList(v) ?? v.split(",")) : [];
    return arr.map((s) => String(s).trim()).filter(Boolean);
  }, z.array(z.string().max(80)).max(max));

export const zUrl = z.preprocess(emptyToUndefined, z.string().trim().url("Enter a full URL (https://...)").optional());

export const zId = z.string().min(1).max(64);

export const zDate = z.preprocess(emptyToUndefined, z.coerce.date().optional());

/** Converts FormData to a plain object; repeated keys become arrays. */
export function formDataToObject(form: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of new Set(form.keys())) {
    if (key.startsWith("$ACTION")) continue; // Next.js internals
    const all = form.getAll(key).filter((v): v is string => typeof v === "string");
    out[key] = all.length > 1 ? all : all[0];
  }
  return out;
}
