"use client";

import { ActionForm } from "@/components/ui/action-form";
import { Input } from "@/components/ui/fields";
import { SubmitButton } from "@/components/ui/button";
import { platformRequestAction } from "@/server/actions/auth";

/** Home page box: "Your platform isn't listed? Tell us its name and project." */
export function PlatformRequestForm() {
  return (
    <ActionForm action={platformRequestAction} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
      <Input name="platformName" label="Platform name" placeholder="e.g. Outlier, Mercor…" required />
      <Input name="projectName" label="Project name" placeholder="e.g. Coding RLHF" />
      <Input name="contactName" label="Your name" autoComplete="name" />
      <Input name="contact" label="WhatsApp or email" placeholder="So we can tell you when it's added" />
      <div className="sm:col-span-2">
        <SubmitButton className="w-full sm:w-auto" pendingText="Sending…">
          Request this platform →
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
