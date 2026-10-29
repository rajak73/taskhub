import { redirect } from "next/navigation";
import { AuthCard } from "@/components/layout/auth-card";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, CheckboxGroup, Input, Textarea } from "@/components/ui/fields";
import { SubmitButton } from "@/components/ui/button";
import { onboardingAction } from "@/server/actions/auth";
import { requireUser, homeFor } from "@/server/auth/guards";
import { getOnboardingProfile } from "@/server/services/accounts";
import { listActivePlatforms } from "@/server/services/catalog";

export const metadata = { title: "Application form" };

export default async function OnboardingPage() {
  const user = await requireUser();
  if (user.role !== "MEMBER" || (user.status !== "PENDING_FORM" && user.status !== "PENDING_REVIEW")) redirect(homeFor(user));

  const [profile, platforms] = await Promise.all([getOnboardingProfile(user.id), listActivePlatforms()]);
  const editing = Boolean(profile);

  return (
    <AuthCard
      wide
      title={editing ? "Edit your application" : "Tell us about yourself"}
      subtitle="We use this to match you with the right projects. Our team will contact you on the number you give."
    >
      <ActionForm action={onboardingAction} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input name="phone" type="tel" label="Mobile number" defaultValue={profile?.phone} placeholder="98XXXXXXXX" required />
          <Input name="whatsapp" type="tel" label="WhatsApp number" hint="Leave empty if same as mobile." defaultValue={profile?.whatsapp ?? ""} />
          <Input name="city" label="City" defaultValue={profile?.city ?? ""} />
          <Input name="hoursPerWeek" type="number" min={1} max={80} label="Hours per week you can give" defaultValue={profile?.hoursPerWeek} required />
        </div>
        <Input name="education" label="Highest education" placeholder="e.g. B.Tech CSE, 2025" defaultValue={profile?.education} required />
        <Input
          name="skills"
          label="Skills"
          hint="Comma separated, e.g. Python, Excel, English writing"
          defaultValue={profile?.skills.join(", ")}
          required
        />
        <Textarea
          name="experience"
          label="Relevant experience"
          rows={4}
          placeholder="Projects, freelancing, previous platform work…"
          defaultValue={profile?.experience}
          required
        />
        {platforms.length > 0 && (
          <CheckboxGroup
            name="interestedPlatformIds"
            label="Platforms you're interested in"
            options={platforms.map((p) => ({ value: p.id, label: p.name }))}
            defaultValues={profile?.interestedPlatformIds}
          />
        )}
        <Input name="howHeard" label="How did you hear about us?" defaultValue={profile?.howHeard ?? ""} />
        <Checkbox
          name="agreedToTerms"
          defaultChecked={profile?.agreedToTerms}
          label="I agree to the terms: I will use my own platform accounts, and I won't share member contact details or take part in contact outside this platform."
        />
        <SubmitButton className="w-full" pendingText="Submitting…">
          {editing ? "Save changes" : "Submit application"}
        </SubmitButton>
      </ActionForm>
    </AuthCard>
  );
}
