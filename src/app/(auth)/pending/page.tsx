import { redirect } from "next/navigation";
import { AuthCard } from "@/components/layout/auth-card";
import { Alert } from "@/components/ui/alert";
import { LinkButton } from "@/components/ui/button";
import { requireUser, homeFor } from "@/server/auth/guards";
import { logoutAction } from "@/server/actions/auth";

export const metadata = { title: "Application status" };

const COPY = {
  PENDING_REVIEW: {
    title: "Application received",
    body: "Our team will review it and contact you on call or WhatsApp, usually within 1–2 working days. Once approved, you'll get access here.",
    tone: "info",
  },
  REJECTED: {
    title: "Application not approved",
    body: "We couldn't approve your application right now.",
    tone: "warning",
  },
  LOCKED: {
    title: "Account locked 🔒",
    body: "A login from another device was detected, so your account is locked on all devices. Our team will contact you on WhatsApp to sort it out.",
    tone: "danger",
  },
  SUSPENDED: {
    title: "Account suspended",
    body: "Your account is suspended. Contact the admin team if you think this is a mistake.",
    tone: "danger",
  },
} as const;

export default async function PendingPage() {
  const user = await requireUser();
  if (!(user.status in COPY) || user.role !== "MEMBER") redirect(homeFor(user));
  const copy = COPY[user.status as keyof typeof COPY];

  return (
    <AuthCard title={copy.title}>
      <Alert tone={copy.tone}>{copy.body}</Alert>
      {user.statusReason && user.status !== "PENDING_REVIEW" && (
        <p className="mt-4 text-sm text-ink-700">
          <span className="font-medium">Reason:</span> {user.statusReason}
        </p>
      )}
      <div className="mt-6 flex flex-wrap gap-2">
        {user.status === "PENDING_REVIEW" && user.passwordHash && (
          <LinkButton href="/onboarding" variant="secondary">
            Edit application
          </LinkButton>
        )}
        <form action={logoutAction}>
          <button className="h-10 px-4 text-sm text-ink-600 hover:text-ink-900">Log out</button>
        </form>
      </div>
    </AuthCard>
  );
}
