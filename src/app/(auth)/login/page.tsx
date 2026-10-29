import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/layout/auth-card";
import { ActionForm } from "@/components/ui/action-form";
import { Input } from "@/components/ui/fields";
import { SubmitButton } from "@/components/ui/button";
import { DeviceFields, DevicePrivacyNote } from "@/components/shared/device-fields";
import { loginAction } from "@/server/actions/auth";
import { getCurrentUser } from "@/server/auth/session";
import { homeFor } from "@/server/auth/guards";

export const metadata = { title: "Log in" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user));

  return (
    <AuthCard title="Log in" subtitle="Use the login ID our team sent you on WhatsApp (or your email).">
      <ActionForm action={loginAction} className="space-y-4">
        <DeviceFields />
        <Input name="identifier" label="Login ID or email" autoComplete="username" autoCapitalize="none" required />
        <Input name="password" type="password" label="Password" autoComplete="current-password" required />
        <SubmitButton className="w-full" pendingText="Logging in…">Log in</SubmitButton>
      </ActionForm>
      <DevicePrivacyNote />
      <p className="mt-6 text-center text-sm text-ink-600">
        No login yet?{" "}
        <Link href="/signup" className="font-medium text-brand-600 hover:underline">
          Sign up
        </Link>{" "}
        and our team will set you up.
      </p>
    </AuthCard>
  );
}
