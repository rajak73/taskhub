"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <h1 className="text-2xl font-semibold text-ink-900">Something went wrong</h1>
      <p className="mt-2 text-sm text-ink-600">Please try again. If it keeps happening, message the support team.</p>
      <Button onClick={reset} className="mt-6" variant="secondary">Try again</Button>
    </div>
  );
}
