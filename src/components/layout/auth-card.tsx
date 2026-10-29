import Link from "next/link";
import type { ReactNode } from "react";
import { APP_NAME } from "@/lib/config";

/** Centered card used by login, signup, onboarding and the pending screen. */
export function AuthCard({ title, subtitle, children, wide }: { title: string; subtitle?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col items-center px-4 py-10 sm:py-16">
      <Link href="/" className="mb-8 text-xl font-semibold tracking-tight text-ink-900">
        {APP_NAME}
      </Link>
      <div className={`w-full ${wide ? "max-w-2xl" : "max-w-md"} rounded-2xl border border-ink-200 bg-white p-6 shadow-sm sm:p-8`}>
        <h1 className="text-xl font-semibold text-ink-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-600">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}
