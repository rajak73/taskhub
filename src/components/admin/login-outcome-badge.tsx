import { Badge, type BadgeTone } from "@/components/ui/primitives";

/** Login event outcomes (see domain/device-policy.ts + accounts.authenticate). */
const OUTCOMES: Record<string, { label: string; tone: BadgeTone }> = {
  ALLOW: { label: "Logged in", tone: "success" },
  BIND: { label: "First device registered", tone: "success" },
  SIGNUP: { label: "Signed up", tone: "info" },
  BAD_PASSWORD: { label: "Wrong password", tone: "warning" },
  LOCKED: { label: "Tried while locked", tone: "warning" },
  NEW_DEVICE: { label: "New device → locked", tone: "danger" },
  SHARED_DEVICE: { label: "Shared device → locked", tone: "danger" },
  BANNED_LOOKALIKE: { label: "Looks like banned device → locked", tone: "danger" },
  DEVICE_BLOCKED: { label: "Blocked device", tone: "danger" },
  DEVICE_BANNED: { label: "Banned device → suspended", tone: "danger" },
  SIGNUP_BLOCKED: { label: "Sign-up from banned device", tone: "danger" },
};

export function LoginOutcomeBadge({ outcome }: { outcome: string }) {
  const o = OUTCOMES[outcome] ?? { label: outcome, tone: "neutral" as const };
  return <Badge tone={o.tone}>{o.label}</Badge>;
}
