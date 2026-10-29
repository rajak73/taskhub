import { describe, expect, it } from "vitest";
import { badgesFor, levelFor, streakFor, xpFor, type ProgressLike } from "./gamification";

const at = (iso: string) => new Date(iso);
const p = (over: Partial<ProgressLike> = {}): ProgressLike => ({
  status: "IN_PROGRESS",
  createdAt: at("2026-10-20T10:00:00+05:30"),
  submittedAt: null,
  reviewedAt: null,
  projectId: "p1",
  chapter: "Basics",
  ...over,
});

describe("xp and levels", () => {
  it("adds XP for start, submit and complete", () => {
    expect(xpFor([p(), p({ status: "SUBMITTED", submittedAt: at("2026-10-20T11:00:00Z") }), p({ status: "COMPLETED" })])).toBe(10 + 50 + 150);
  });
  it("levels up at 300, 900, 1800 XP", () => {
    expect(levelFor(0)).toMatchObject({ level: 1, intoLevel: 0, levelSize: 300 });
    expect(levelFor(299).level).toBe(1);
    expect(levelFor(300)).toMatchObject({ level: 2, intoLevel: 0, levelSize: 600 });
    expect(levelFor(1000)).toMatchObject({ level: 3, intoLevel: 100 });
  });
});

describe("streak", () => {
  const now = at("2026-10-27T20:00:00+05:30");
  it("counts consecutive days ending today", () => {
    const s = streakFor([p({ createdAt: at("2026-10-25T09:00:00+05:30") }), p({ createdAt: at("2026-10-26T23:30:00+05:30") }), p({ createdAt: at("2026-10-27T08:00:00+05:30") })], now);
    expect(s).toEqual({ current: 3, best: 3, activeToday: true });
  });
  it("keeps yesterday's streak alive and breaks on a gap", () => {
    const s = streakFor([p({ createdAt: at("2026-10-22T09:00:00+05:30") }), p({ createdAt: at("2026-10-23T09:00:00+05:30") }), p({ createdAt: at("2026-10-26T09:00:00+05:30") })], now);
    expect(s).toEqual({ current: 1, best: 2, activeToday: false });
  });
});

describe("badges", () => {
  it("earns chapter master only when every task in the chapter is done", () => {
    const totals = new Map([["p1::Basics", 2]]);
    const one = badgesFor([p({ status: "COMPLETED" })], totals, 1, 0);
    expect(one.find((b) => b.id === "chapter")?.earned).toBe(false);
    const both = badgesFor([p({ status: "COMPLETED" }), p({ status: "COMPLETED" })], totals, 1, 0);
    expect(both.find((b) => b.id === "chapter")?.earned).toBe(true);
    expect(both.find((b) => b.id === "finisher")?.earned).toBe(true);
  });
});
