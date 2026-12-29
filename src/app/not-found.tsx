import Link from "next/link";
import { ArrowLeft, Compass, Search } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-5 py-16">
      <div className="w-full max-w-xl text-center">
        <p className="font-display text-[88px] font-medium leading-none text-brand-200">404</p>
        <p className="eyebrow mt-4">Page not found</p>
        <h1 className="display-title mt-2 text-3xl sm:text-4xl">We couldn&apos;t find that page.</h1>
        <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-slate-600">
          The link may be outdated, or the record you are looking for is not published in the public directory. Only
          verified doctors and facilities appear publicly.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-2 sm:flex-row">
          <Button asChild>
            <Link href="/doctors">
              <Search className="h-4 w-4" aria-hidden /> Search doctors
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/map">
              <Compass className="h-4 w-4" aria-hidden /> Explore the map
            </Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href="/">
              <ArrowLeft className="h-4 w-4" aria-hidden /> Home
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
