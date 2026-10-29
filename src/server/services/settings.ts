/**
 * Admin-editable settings kept in `app_settings`. Missing keys fall back to
 * the defaults below, so a fresh database works without seeding.
 */
import { inArray } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { audit } from "@/server/audit";

export type AppSettings = {
  /** OFF = every published task is open and prices show as "Free". */
  paymentsEnabled: boolean;
  /** Shown on the home page, e.g. "80%+". Keep it true to your real numbers. */
  acceptanceRate: string;
  /** Support WhatsApp number shown on the home page (digits, with country code). */
  supportWhatsapp: string;
};

export const DEFAULT_SETTINGS: AppSettings = {
  paymentsEnabled: false,
  acceptanceRate: "80%+",
  supportWhatsapp: "",
};

const KEYS = Object.keys(DEFAULT_SETTINGS) as Array<keyof AppSettings>;

export async function getSettings(): Promise<AppSettings> {
  const rows = await db.select().from(schema.appSettings).where(inArray(schema.appSettings.key, KEYS));
  const out = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  for (const r of rows) if (typeof r.value === typeof DEFAULT_SETTINGS[r.key as keyof AppSettings]) out[r.key] = r.value;
  return out as AppSettings;
}

export async function saveSettings(adminId: string, input: AppSettings): Promise<void> {
  await db.transaction(async (tx) => {
    for (const key of KEYS) {
      await tx
        .insert(schema.appSettings)
        .values({ key, value: input[key] })
        .onConflictDoUpdate({ target: schema.appSettings.key, set: { value: input[key] } });
    }
    await audit({ actorId: adminId, action: "settings.saved", targetType: "settings", meta: { ...input } }, tx);
  });
}
