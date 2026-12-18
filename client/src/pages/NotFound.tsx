import { ArrowRight, CalendarDays, Compass } from "lucide-react";
import { Link, useLocation } from "wouter";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BRAND_LOGO_URL } from "@shared/config";

export default function NotFound() {
  const [, setLocation] = useLocation();

  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-foreground">
      <header className="app-topbar">
        <div className="container flex h-16 items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2.5" aria-label="NextLecture home">
            <img
              src={BRAND_LOGO_URL}
              alt="NextLecture"
              width={32}
              height={32}
              className="h-8 w-8 shrink-0 rounded-xl object-cover shadow-sm shadow-teal-950/25"
            />
            <span className="font-display text-lg font-semibold tracking-[-0.04em]">NextLecture</span>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setLocation("/app")}
              className="app-header-button"
            >
              Open app
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="container grid max-w-[80rem] place-items-center py-20 sm:py-28">
        <div className="nl-enter w-full max-w-xl text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-[1.4rem] bg-teal-50 text-teal-700 dark:bg-teal-950/45 dark:text-teal-300">
            <Compass className="h-7 w-7" aria-hidden="true" />
          </span>
          <p className="eyebrow mt-7 justify-center">404 — PAGE NOT FOUND</p>
          <h1 className="mt-4 font-display text-5xl font-semibold tracking-[-0.055em] sm:text-6xl">
            This page took a wrong turn.
          </h1>
          <p className="mx-auto mt-4 max-w-md text-base leading-7 text-muted-foreground">
            The page you’re looking for doesn’t exist — it may have moved, or the link
            was mistyped. Your timetable is one tap away.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href="/app"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 text-base font-semibold text-white shadow-lg shadow-teal-900/15 transition hover:-translate-y-0.5 hover:bg-teal-800 active:scale-[0.97]"
            >
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
              Open timetable
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-card px-5 text-base font-semibold text-foreground shadow-sm transition hover:-translate-y-0.5 hover:border-teal-700/30 hover:text-teal-700 active:scale-[0.97] dark:hover:text-teal-300"
            >
              Back to home
            </Link>
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm font-semibold text-muted-foreground">
            <Link href="/vacant-rooms" className="transition hover:text-teal-700 dark:hover:text-teal-300">Vacant rooms</Link>
            <Link href="/campus" className="transition hover:text-teal-700 dark:hover:text-teal-300">Notices</Link>
            <Link href="/papers" className="transition hover:text-teal-700 dark:hover:text-teal-300">Previous papers</Link>
            <Link href="/syllabus" className="transition hover:text-teal-700 dark:hover:text-teal-300">Syllabus AI</Link>
          </div>
        </div>
      </main>

      <footer className="container pb-10 text-center text-xs text-muted-foreground">
        © 2026 NextLecture · Made for GNDEC students
      </footer>
    </div>
  );
}
