import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { AssistantPanel } from "@/components/shared/assistant-panel";
import { isGroqConfigured } from "@/server/ai/groq";
import { requireAdmin } from "@/server/auth/guards";
import { adminStats } from "@/server/services/members";
import { adminUnreadThreadCount } from "@/server/services/messaging";
import { newPlatformRequestCount } from "@/server/services/catalog";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin();
  const [stats, unread, requests] = await Promise.all([adminStats(), adminUnreadThreadCount(), newPlatformRequestCount()]);

  return (
    <AppShell
      area="admin"
      user={{ label: admin.fullName, sublabel: admin.email }}
      nav={[
        { href: "/admin", label: "Overview", exact: true },
        { href: "/admin/applicants", label: "Applicants", badge: stats.pendingReview },
        { href: "/admin/members", label: "Members" },
        { href: "/admin/submissions", label: "Submissions", badge: stats.submissionsWaiting },
        { href: "/admin/messages", label: "Messages", badge: unread },
        { href: "/admin/catalog", label: "Catalog" },
        { href: "/admin/requests", label: "Platform requests", badge: requests },
        { href: "/admin/security", label: "🔒 Security", badge: stats.locked },
        { href: "/admin/settings", label: "Settings" },
        { href: "/admin/plans", label: "Plans" },
        { href: "/admin/subscriptions", label: "Subscriptions" },
        { href: "/admin/audit", label: "Audit log" },
        { href: "/admin/games", label: "🧩 Break zone" },
      ]}
    >
      {children}
      <AssistantPanel enabled={isGroqConfigured()} isAdmin />
    </AppShell>
  );
}
