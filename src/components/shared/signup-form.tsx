"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ActionForm } from "@/components/ui/action-form";
import { Input } from "@/components/ui/fields";
import { SubmitButton } from "@/components/ui/button";
import { useFormState } from "@/components/ui/form-context";
import { DeviceFields } from "./device-fields";
import { signupAction } from "@/server/actions/auth";

/** Name + email + WhatsApp. On success shows a "our team will connect with you" popup. */
export function SignupForm() {
  return (
    <ActionForm action={signupAction} className="space-y-4" resetOnSuccess showMessage={false}>
      <DeviceFields />
      <ErrorBanner />
      <Input name="fullName" label="Full name" autoComplete="name" required />
      <Input name="email" type="email" label="Email" autoComplete="email" required />
      <Input name="whatsapp" type="tel" label="WhatsApp number" autoComplete="tel" placeholder="98765 43210" hint="Our team will message you here." required />
      <SubmitButton className="w-full" pendingText="Submitting…">
        Submit
      </SubmitButton>
      <SuccessPopup />
    </ActionForm>
  );
}

function ErrorBanner() {
  const { state } = useFormState();
  if (!state || state.ok || !state.message) return null;
  return <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900" role="alert">{state.message}</p>;
}

function SuccessPopup() {
  const { state } = useFormState();
  const [openAt, setOpenAt] = useState<number | null>(null);
  useEffect(() => {
    if (state?.ok) setOpenAt(state.at ?? Date.now());
  }, [state]);
  if (!openAt) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="signup-done">
      <div className="pop-in w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
        <p className="text-5xl" aria-hidden>
          🎉
        </p>
        <h2 id="signup-done" className="mt-3 text-xl font-semibold text-ink-900">
          Thank you!
        </h2>
        <p className="mt-2 text-sm text-ink-600">
          Aapki details mil gayi hain. <span className="font-medium text-ink-900">Hamari team jald hi WhatsApp pe aapse connect karegi</span> aur aapko login ID
          bhejegi.
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <Link href="/" className="rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700">
            Back to home
          </Link>
          <button type="button" onClick={() => setOpenAt(null)} className="rounded-lg px-4 py-2 text-sm text-ink-600 hover:bg-ink-100">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
