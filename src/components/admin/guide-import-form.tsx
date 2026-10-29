"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { ActionForm } from "@/components/ui/action-form";
import { Textarea } from "@/components/ui/fields";
import { Button, SubmitButton } from "@/components/ui/button";
import { importGuideAction } from "@/server/actions/admin";
import { ImportWaitScreen } from "./import-wait-screen";

const EXAMPLE = `# Chapter 1: Basics

## Account setup
Create your account on the platform and finish your profile.

## Read the guidelines
Read the project guidelines twice and note the key rules.

# Chapter 2: Real work

## Your first task
...`;

/**
 * Paste a guide or load a .md file, then import. Re-importing an edited guide
 * updates the same tasks in place (progress is kept).
 */
export function GuideImportForm({
  projectId,
  initialMarkdown,
  claudeAvailable,
}: {
  projectId: string;
  initialMarkdown: string | null;
  claudeAvailable: boolean;
}) {
  const [markdown, setMarkdown] = useState(initialMarkdown ?? "");
  const [fileName, setFileName] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMarkdown(await file.text());
    setFileName(file.name);
    e.target.value = "";
  }

  return (
    <ActionForm action={importGuideAction} className="space-y-4">
      <input type="hidden" name="projectId" value={projectId} />
      <div className="flex flex-wrap items-center gap-2">
        <input ref={fileRef} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" className="hidden" onChange={onFile} />
        <Button type="button" variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
          Load .md file
        </Button>
        {fileName && <span className="text-xs text-ink-500">Loaded {fileName}</span>}
      </div>
      <Textarea
        name="markdown"
        label="Guide (Markdown)"
        rows={16}
        className="font-mono text-[13px]"
        placeholder={EXAMPLE}
        value={markdown}
        onChange={(e) => setMarkdown(e.target.value)}
        hint="Paste the whole project guide. To update, edit it here (or load the new file) and import again."
      />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-ink-800">How to split it into tasks</legend>
        <label className="flex items-start gap-2.5 text-sm text-ink-800">
          <input type="radio" name="engine" value="claude" defaultChecked={claudeAvailable} disabled={!claudeAvailable} className="mt-0.5 accent-brand-600" />
          <span>
            Claude Opus 5.5 (smartest)
            <span className="block text-xs text-ink-500">
              {claudeAvailable
                ? "Understands any layout, groups tasks into topics and recognises renamed tasks. Thinks hard — takes 1–2 minutes."
                : "Add ANTHROPIC_API_KEY to .env to enable."}
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2.5 text-sm text-ink-800">
          <input type="radio" name="engine" value="headings" defaultChecked={!claudeAvailable} className="mt-0.5 accent-brand-600" />
          <span>
            Headings (free)
            <span className="block text-xs text-ink-500"># Chapter, ## Task. Text under a ## heading is that task&apos;s guide.</span>
          </span>
        </label>
      </fieldset>
      <p className="text-xs text-ink-500">
        Nothing changes until you check the preview and press Publish. Matching tasks are then updated in place (progress kept, the
        task someone is on shows the new guide right away); tasks no longer in the guide are hidden, not deleted.
      </p>
      <SubmitButton pendingText="Reading the guide…" disabled={markdown.trim().length < 10}>
        Make tasks → preview
      </SubmitButton>
      <ImportWaitScreen />
    </ActionForm>
  );
}
