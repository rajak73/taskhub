/**
 * Groups position-ordered tasks into consecutive chapter blocks for display.
 * Tasks without a chapter form an untitled block.
 */
export function groupByChapter<T extends { chapter: string | null }>(tasks: T[]) {
  const groups: Array<{ key: string; title: string | null; tasks: T[] }> = [];
  for (const t of tasks) {
    const prev = groups[groups.length - 1];
    if (prev && prev.title === t.chapter) prev.tasks.push(t);
    else groups.push({ key: `${groups.length}-${t.chapter ?? ""}`, title: t.chapter, tasks: [t] });
  }
  return groups;
}
