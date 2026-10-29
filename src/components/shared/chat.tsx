import type { ThreadMessage } from "@/server/services/messaging";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { ActionForm } from "@/components/ui/action-form";
import { Textarea } from "@/components/ui/fields";
import { SubmitButton } from "@/components/ui/button";
import type { ActionState } from "@/server/action";

/** Message list + composer. Used by both the member inbox and the admin inbox. */
export function Chat({
  messages,
  mineIsAdmin,
  action,
  hidden,
  emptyText,
}: {
  messages: ThreadMessage[];
  /** True when the viewer is an admin (their bubbles = admin messages). */
  mineIsAdmin: boolean;
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  hidden?: Record<string, string>;
  emptyText: string;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="max-h-[60vh] space-y-3 overflow-y-auto rounded-xl border border-ink-200 bg-white p-4">
        {messages.length === 0 && <p className="py-8 text-center text-sm text-ink-500">{emptyText}</p>}
        {messages.map((m) => {
          const mine = m.fromAdmin === mineIsAdmin;
          return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[80%] rounded-2xl px-4 py-2.5", mine ? "bg-brand-600 text-white" : "bg-ink-100 text-ink-900")}>
                <p className={cn("mb-0.5 text-xs", mine ? "text-brand-100" : "text-ink-500")}>
                  {m.senderLabel} · {formatDateTime(m.createdAt)}
                </p>
                <p className="whitespace-pre-wrap text-sm">{m.body}</p>
              </div>
            </div>
          );
        })}
      </div>
      <ActionForm action={action} resetOnSuccess showMessage={false} className="space-y-2">
        {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <Textarea name="body" rows={3} placeholder="Write a message…" aria-label="Message" />
        <div className="flex justify-end">
          <SubmitButton pendingText="Sending…">Send</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}
