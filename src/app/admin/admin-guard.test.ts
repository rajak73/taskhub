import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ user: null as object | null }));
vi.mock("@/server/auth/session", () => ({ getCurrentUser: async () => session.user }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  redirect: (url: string) => fail(`redirect ${url}`),
}));
vi.mock("@/server/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/db")>()),
  db: new Proxy({}, { get: () => fail("database reached") }),
}));

function fail(message: string): never {
  throw new Error(message);
}

// Layouts don't re-run on every request, so each admin page has to check the role itself.
const dir = fileURLToPath(new URL(".", import.meta.url));
const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("page.tsx"));
const pages = await Promise.all(files.map(async (f) => [f, (await import(dir + f)).default] as const));
const props = { params: Promise.resolve({ id: "x", importId: "x", memberId: "x" }), searchParams: Promise.resolve({}) };
const member = { role: "MEMBER", status: "APPROVED", mustChangePassword: false };

describe("admin pages", () => {
  it("are all found", () => expect(files).toContain("members/[id]/page.tsx"));

  it.each(pages)("%s turns away members and visitors before touching the database", async (_, Page) => {
    session.user = member;
    await expect(Page(props)).rejects.toThrow("redirect /app");
    session.user = null;
    await expect(Page(props)).rejects.toThrow("redirect /login");
    session.user = { ...member, role: "ADMIN" };
    await expect(Page(props)).rejects.toThrow("database reached");
  });
});
