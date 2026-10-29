import { describe, expect, it } from "vitest";
import { parseGuideByHeadings, planGuideSync, sliceLines, summarize, taskKey } from "./guide";

const guide = `# Chapter 1: Basics

## Task 1: Account setup
Create your account.

- verify email

## Task 2: Read the guidelines
Read them twice.

# Chapter 2: Real work

## Write your first prompt
\`\`\`
# not a heading inside code
\`\`\`
Done.
`;

describe("parseGuideByHeadings", () => {
  it("splits chapters (#) and tasks (##), stripping task numbering", () => {
    const tasks = parseGuideByHeadings(guide);
    expect(tasks.map((t) => [t.chapter, t.title])).toEqual([
      ["Chapter 1: Basics", "Account setup"],
      ["Chapter 1: Basics", "Read the guidelines"],
      ["Chapter 2: Real work", "Write your first prompt"],
    ]);
    expect(tasks[0].content).toBe("Create your account.\n\n- verify email");
    expect(tasks[2].content).toContain("# not a heading inside code");
  });

  it("treats # as tasks when the guide has no ## headings", () => {
    const tasks = parseGuideByHeadings("# One\nbody\n# Two\nmore");
    expect(tasks.map((t) => [t.chapter, t.title])).toEqual([[null, "One"], [null, "Two"]]);
  });
});

describe("helpers", () => {
  it("taskKey ignores numbering, case and punctuation", () => {
    expect(taskKey("Task 3: Pehla Prompt!")).toBe("pehla prompt");
    expect(taskKey("pehla prompt")).toBe("pehla prompt");
  });
  it("summarize takes the first plain line", () => {
    expect(summarize("\n**Bold** start here.\nmore")).toBe("Bold start here.");
  });
  it("sliceLines is 1-based and inclusive", () => {
    expect(sliceLines("a\nb\nc\nd", 2, 3)).toBe("b\nc");
  });
});

describe("planGuideSync", () => {
  const existing = [
    { id: "t1", title: "Account setup", sourceKey: "account setup", position: 1 },
    { id: "t2", title: "Old task", sourceKey: "old task", position: 2 },
    { id: "t3", title: "Read the guidelines", sourceKey: null, position: 3 },
  ];

  it("reuses tasks by title, adds new ones, and lists removed ones", () => {
    const plan = planGuideSync(existing, parseGuideByHeadings(guide));
    expect(plan.ordered.map((t) => t.id)).toEqual(["t1", "t3", null]);
    expect(plan.removedIds).toEqual(["t2"]);
  });

  it("prefers the AI parser's explicit match (renamed task keeps its progress)", () => {
    const plan = planGuideSync(existing, [
      { chapter: null, title: "Renamed old task", summary: "", content: "x", matchTaskId: "t2" },
      { chapter: null, title: "Account setup", summary: "", content: "x", matchTaskId: "nope" },
    ]);
    expect(plan.ordered.map((t) => t.id)).toEqual(["t2", "t1"]);
    expect(plan.removedIds).toEqual(["t3"]);
  });

  it("never maps two guide tasks to the same existing task", () => {
    const plan = planGuideSync(existing, [
      { chapter: null, title: "Account setup", summary: "", content: "x" },
      { chapter: null, title: "Account setup", summary: "", content: "y", matchTaskId: "t1" },
    ]);
    expect(plan.ordered.map((t) => t.id)).toEqual(["t1", null]);
  });
});
