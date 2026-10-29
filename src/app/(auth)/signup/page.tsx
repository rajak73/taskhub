import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/layout/auth-card";
import { SignupForm } from "@/components/shared/signup-form";
import { DevicePrivacyNote } from "@/components/shared/device-fields";
import { getCurrentUser } from "@/server/auth/session";
import { homeFor } from "@/server/auth/guards";

export const metadata = { title: "Sign up" };

export default async function SignupPage() {
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user));

  return (
    <AuthCard title="Join us 🚀" subtitle="Bas 3 cheezein bharo. Hamari team aapse WhatsApp pe baat karke login ID degi.">
      <SignupForm />
      <DevicePrivacyNote />
      <p className="mt-6 text-center text-sm text-ink-600">
        Already have a login ID?{" "}
        <Link href="/login" className="font-medium text-brand-600 hover:underline">
          Log in
        </Link>
      </p>
    </AuthCard>
  );
}
