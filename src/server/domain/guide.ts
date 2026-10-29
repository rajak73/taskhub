/**
 * Pure rules for turning a project's Markdown guide into tasks and for
 * syncing a re-imported guide onto the tasks that already exist.
 * No database — fully unit-tested.
 */

export type ParsedTask = {
  chapter: string | null;
  title: string;
  summary: string;
  content: string;
  submissionHint?: string | null;
  /** Existing task id an AI parser says this task corresponds to (optional hint). */
  matchTaskId?: string | null;
};

export type ExistingTask = {
  id: string;
  title: string;
  sourceKey: string | null;
  position: number;
};

export type GuideSyncPlan = {
  /** Final order of the guide's tasks. `id` is set when an existing task is reused. */
  ordered: Array<ParsedTask & { id: string | null; sourceKey: string }>;
  /** Existing tasks no longer in the guide (hidden, not deleted, so progress survives). */
  removedIds: string[];
};

/** Identity of a task across imports: its title without numbering, case or punctuation. */
export function taskKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/^\s*(task|step)?\s*#?\s*\d+\s*[:.)\-–—]\s*/i, "") // "Task 3: Foo" → "foo"
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** First plain sentence of a section, for the one-line summary in task lists. */
export function summarize(content: string, max = 200): string {
  for (const raw of content.split("\n")) {
    const line = raw
      .replace(/^\s*(#+|[-*+]|\d+\.|>)\s*/, "")
      .replace(/[*_`[\]]/g, "")
      .trim();
    if (line && !line.startsWith("|") && !/^[-=]{3,}$/.test(line)) {
      return line.length > max ? `${line.slice(0, max - 1)}…` : line;
    }
  }
  return "See the guide for details.";
}

const stripNumbering = (title: string) => title.replace(/^\s*(task|step)\s*#?\s*\d+\s*[:.)\-–—]\s*/i, "").trim() || title.trim();

/**
 * Free, offline parser.
 *   `# Chapter`  → starts a chapter
 *   `## Task`    → starts a task (body until the next # or ##)
 * A guide with no `##` at all treats every `#` as a task.
 */
export function parseGuideByHeadings(markdown: string): ParsedTask[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const hasTaskHeadings = lines.some((l) => /^##\s+\S/.test(l));
  const taskLevel = hasTaskHeadings ? /^##\s+(.+?)\s*#*\s*$/ : /^#\s+(.+?)\s*#*\s*$/;
  const chapterLevel = hasTaskHeadings ? /^#\s+(.+?)\s*#*\s*$/ : null;

  const out: ParsedTask[] = [];
  let chapter: string | null = null;
  let current: { title: string; chapter: string | null; body: string[] } | null = null;
  let inFence = false;

  const flush = () => {
    if (!current) return;
    const content = current.body.join("\n").trim();
    out.push({ chapter: current.chapter, title: stripNumbering(current.title), summary: summarize(content), content: content || current.title });
    current = null;
  };

  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const chapterMatch = !inFence && chapterLevel ? line.match(chapterLevel) : null;
    const taskMatch = !inFence ? line.match(taskLevel) : null;
    if (chapterMatch) {
      flush();
      chapter = chapterMatch[1].trim();
    } else if (taskMatch) {
      flush();
      current = { title: taskMatch[1].trim(), chapter, body: [] };
    } else if (current) {
      current.body.push(line);
    }
  }
  flush();
  return out;
}

/** Inclusive 1-based line range → that slice of the guide (used with the AI parser's output). */
export function sliceLines(markdown: string, startLine: number, endLine: number): string {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const start = Math.max(1, Math.floor(startLine));
  const end = Math.min(lines.length, Math.floor(endLine));
  return end < start ? "" : lines.slice(start - 1, end).join("\n").trim();
}

/**
 * Match the new guide's tasks to existing ones:
 *   1. the AI parser's explicit `matchTaskId` (if it names a real, unused task)
 *   2. otherwise the same `taskKey` (title without numbering)
 * Everything unmatched is new; existing tasks left over are removed from the guide.
 */
export function planGuideSync(existing: ExistingTask[], parsed: ParsedTask[]): GuideSyncPlan {
  const byId = new Map(existing.map((t) => [t.id, t]));
  const byKey = new Map<string, ExistingTask>();
  for (const t of [...existing].sort((a, b) => a.position - b.position)) {
    const key = t.sourceKey ?? taskKey(t.title);
    if (!byKey.has(key)) byKey.set(key, t);
  }
  const used = new Set<string>();

  const ordered = parsed.map((p) => {
    const key = taskKey(p.title) || `task-${used.size + 1}`;
    let match: ExistingTask | undefined;
    if (p.matchTaskId && byId.has(p.matchTaskId) && !used.has(p.matchTaskId)) match = byId.get(p.matchTaskId);
    if (!match) {
      const candidate = byKey.get(key);
      if (candidate && !used.has(candidate.id)) match = candidate;
    }
    if (match) used.add(match.id);
    return { ...p, id: match?.id ?? null, sourceKey: key };
  });

  const removedIds = existing
    .filter((t) => !used.has(t.id))
    .sort((a, b) => a.position - b.position)
    .map((t) => t.id);
  return { ordered, removedIds };
}
