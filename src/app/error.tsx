"use client";

import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-5 py-16">
      <div className="card-surface w-full max-w-lg p-8 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-coral-50 text-coral-600">
          <AlertTriangle className="h-6 w-6" aria-hidden />
        </span>
        <p className="eyebrow mt-5">Something went wrong</p>
        <h1 className="display-title mt-2 text-3xl">This page could not be loaded.</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          An unexpected error interrupted the request. Your data has not been changed. Try again, or return to the
          registry home page.
        </p>
        {error.digest ? (
          <p className="mt-3 font-mono text-xs text-slate-400">Reference: {error.digest}</p>
        ) : null}
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Button onClick={() => reset()}>
            <RotateCcw className="h-4 w-4" aria-hidden /> Try again
          </Button>
          <Button asChild variant="secondary">
            <Link href="/">
              <Home className="h-4 w-4" aria-hidden /> Back to home
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
