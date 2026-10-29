import Link from "next/link";
import type { ReactNode } from "react";
import { APP_NAME } from "@/lib/config";
import { logoutAction } from "@/server/actions/auth";
import { NavLinks, type NavItem } from "./nav-links";

/** Shared frame for the member area and the admin area. */
export function AppShell({
  nav,
  user,
  area,
  children,
}: {
  nav: NavItem[];
  user: { label: string; sublabel: string };
  area: "member" | "admin";
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="border-b border-ink-200 bg-white lg:sticky lg:top-0 lg:h-dvh lg:border-b-0 lg:border-r">
        <div className="flex h-full flex-col lg:overflow-y-auto">
          <div className="flex items-center justify-between px-5 py-4">
            <Link href={area === "admin" ? "/admin" : "/app"} className="text-lg font-semibold tracking-tight text-ink-900">
              {APP_NAME}
            </Link>
            <div className="flex items-center gap-3">
              {area === "admin" && <span className="rounded bg-ink-900 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">Admin</span>}
              <form action={logoutAction} className="lg:hidden">
                <button className="text-sm text-ink-600 hover:text-ink-900">Log out</button>
              </form>
            </div>
          </div>
          <NavLinks items={nav} />
          <Link href="/" className="mx-3 mt-1 hidden rounded-lg px-3 py-2 text-sm text-ink-500 hover:bg-ink-100 hover:text-ink-900 lg:block">
            ← Home page
          </Link>
          <div className="mt-auto hidden border-t border-ink-100 px-5 py-4 lg:block">
            <p className="truncate text-sm font-medium text-ink-900">{user.label}</p>
            <p className="truncate text-xs text-ink-500">{user.sublabel}</p>
            <form action={logoutAction} className="mt-3">
              <button className="text-sm text-ink-600 hover:text-ink-900">Log out</button>
            </form>
          </div>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">{children}</main>
    </div>
  );
}
