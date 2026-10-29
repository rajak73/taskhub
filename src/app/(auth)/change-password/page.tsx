import { AuthCard } from "@/components/layout/auth-card";
import { ActionForm } from "@/components/ui/action-form";
import { Input } from "@/components/ui/fields";
import { SubmitButton } from "@/components/ui/button";
import { changePasswordAction, logoutAction } from "@/server/actions/auth";
import { requireUser } from "@/server/auth/guards";

export const metadata = { title: "Set your password" };

export default async function ChangePasswordPage() {
  const user = await requireUser();
  return (
    <AuthCard
      title={user.mustChangePassword ? "Set your own password 🔑" : "Change password"}
      subtitle={user.mustChangePassword ? "You logged in with a temporary password. Pick your own to continue." : undefined}
    >
      <ActionForm action={changePasswordAction} className="space-y-4">
        <Input
          name="currentPassword"
          type="password"
          label={user.mustChangePassword ? "Temporary password" : "Current password"}
          autoComplete="current-password"
          required
        />
        <Input name="newPassword" type="password" label="New password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." required />
        <Input name="confirmPassword" type="password" label="Confirm new password" autoComplete="new-password" required />
        <SubmitButton className="w-full" pendingText="Saving…">Save password</SubmitButton>
      </ActionForm>
      <form action={logoutAction} className="mt-4 text-center">
        <button className="text-sm text-ink-600 hover:text-ink-900">Log out</button>
      </form>
    </AuthCard>
  );
}
