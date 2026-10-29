"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import type { ActionState } from "@/server/action";
import { FormStateContext } from "./form-context";
import { Alert } from "./alert";

type ServerAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/**
 * Wrap any form that posts to a server action built with `action()`.
 * Shows the success/error banner and gives every field its own error,
 * so individual forms contain only their fields.
 *
 * Submits manually (instead of <form action>) so React does not clear the
 * user's input when validation fails.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  showMessage = true,
  confirm,
}: {
  action: ServerAction;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  showMessage?: boolean;
  /** Ask the browser to confirm before sending (for destructive actions). */
  confirm?: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    if (confirm && !window.confirm(confirm)) return;
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const data = new FormData(e.currentTarget, submitter);
    startTransition(() => formAction(data));
  }

  return (
    <FormStateContext.Provider value={{ state, pending }}>
      {/* method=post: if someone submits before the page hydrates, the browser must not put fields (passwords!) in the URL. */}
      <form ref={ref} method="post" onSubmit={onSubmit} className={className} noValidate>
        {showMessage && state?.message && (
          <Alert tone={state.ok ? "success" : "danger"} className="mb-4">
            {state.message}
          </Alert>
        )}
        {children}
      </form>
    </FormStateContext.Provider>
  );
}
