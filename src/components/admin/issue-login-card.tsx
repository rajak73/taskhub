"use client";

import { useState } from "react";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/button";
import { useFormState } from "@/components/ui/form-context";
import { issueLoginAction } from "@/server/actions/admin";
import { waLink } from "@/lib/format";

/**
 * "Approve & create login" / "Reset password". The new password is shown
 * once, with copy and a WhatsApp button that pre-fills the message.
 */
export function IssueLoginCard({
  memberId,
  loginId,
  hasPassword,
  mustChangePassword,
  appName,
  loginUrl,
}: {
  memberId: string;
  loginId: string | null;
  hasPassword: boolean;
  mustChangePassword: boolean;
  appName: string;
  loginUrl: string;
}) {
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-y-1 text-sm">
        <dt className="text-ink-500">Login ID</dt>
        <dd className="font-mono text-ink-900">{loginId ?? "—"}</dd>
        <dt className="text-ink-500">Password</dt>
        <dd className="text-ink-900">{!hasPassword ? "Not issued yet" : mustChangePassword ? "Temporary (not changed yet)" : "Set by member"}</dd>
      </dl>
      <ActionForm
        action={issueLoginAction}
        confirm={hasPassword ? "Reset this member's password? Their current password stops working." : undefined}
        className="space-y-3"
      >
        <input type="hidden" name="memberId" value={memberId} />
        <SubmitButton size="sm" variant={hasPassword ? "secondary" : "primary"} pendingText="Creating…">
          {hasPassword ? "Reset password" : "✅ Approve & create login"}
        </SubmitButton>
        <IssuedLogin appName={appName} loginUrl={loginUrl} />
      </ActionForm>
    </div>
  );
}

function IssuedLogin({ appName, loginUrl }: { appName: string; loginUrl: string }) {
  const { state } = useFormState();
  const [copied, setCopied] = useState(false);
  const d = state?.ok ? state.data : undefined;
  if (!d?.loginId || !d.password) return null;

  const message = `Hi ${d.name.split(" ")[0]}! 👋 Aapka ${appName} account ready hai.\n\nLogin: ${loginUrl}\nLogin ID: ${d.loginId}\nPassword: ${d.password}\n\nPehli baar login karte hi apna password badal lena. Note: account ek hi device pe chalega.`;
  const wa = waLink(d.whatsapp, message);

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked — the text is on screen to copy by hand
    }
  }

  return (
    <div className="pop-in rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm">
      <p className="font-medium text-emerald-900">Login created — send it now (password is shown only once)</p>
      <dl className="mt-2 grid grid-cols-[6rem_minmax(0,1fr)] gap-y-1">
        <dt className="text-emerald-800">Login ID</dt>
        <dd className="select-all font-mono font-semibold text-ink-900">{d.loginId}</dd>
        <dt className="text-emerald-800">Password</dt>
        <dd className="select-all font-mono font-semibold text-ink-900">{d.password}</dd>
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        {wa && (
          <a href={wa} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-700">
            💬 Send on WhatsApp
          </a>
        )}
        <button type="button" onClick={copy} className="rounded-lg bg-white px-3 py-1.5 font-medium text-ink-800 ring-1 ring-ink-200 hover:bg-ink-50">
          {copied ? "Copied ✓" : "Copy message"}
        </button>
      </div>
    </div>
  );
}
