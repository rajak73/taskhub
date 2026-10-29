import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { AssistantPanel } from "@/components/shared/assistant-panel";
import { isGroqConfigured } from "@/server/ai/groq";
import { requireApprovedMember } from "@/server/auth/guards";
import { memberUnreadCount } from "@/server/services/messaging";
import { getSettings } from "@/server/services/settings";

export default async function MemberLayout({ children }: { children: ReactNode }) {
  const user = await requireApprovedMember();
  const [unread, settings] = await Promise.all([memberUnreadCount(user.id), getSettings()]);

  return (
    <AppShell
      area="member"
      user={{ label: user.fullName, sublabel: user.email }}
      nav={[
        { href: "/app", label: "Dashboard", exact: true },
        { href: "/app/platforms", label: "Platforms" },
        ...(settings.paymentsEnabled ? [{ href: "/app/billing", label: "Subscription" }] : []),
        { href: "/app/messages", label: "Messages", badge: unread },
        { href: "/app/games", label: "🧩 Break zone" },
      ]}
    >
      {children}
      <AssistantPanel enabled={isGroqConfigured()} />
    </AppShell>
  );
}
