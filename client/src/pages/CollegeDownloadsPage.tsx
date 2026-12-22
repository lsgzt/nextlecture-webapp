import { ExternalLink, FileDown, LoaderCircle, RefreshCw, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { AppBottomNav } from "@/components/AppBottomNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UniversalSearch } from "@/components/UniversalSearch";
import { trpc } from "@/lib/trpc";
import { BRAND_LOGO_URL } from "@shared/config";

export default function CollegeDownloadsPage() {
  const [query, setQuery] = useState("");
  const downloadsQuery = trpc.downloads.list.useQuery(undefined, {
    staleTime: 30 * 60 * 1000,
    refetchOnMount: true,
    retry: 1,
  });

  const links = downloadsQuery.data?.links ?? [];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return links;
    return links.filter(link => link.title.toLowerCase().includes(q));
  }, [links, query]);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#f7f8f6] text-foreground dark:bg-[#101917]">
      <header className="app-topbar">
        <div className="container flex h-16 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/" aria-label="NextLecture home">
              <img
                src={BRAND_LOGO_URL}
                alt="NextLecture timetable logo"
                width={32}
                height={32}
                className="h-8 w-8 shrink-0 rounded-xl object-cover shadow-sm shadow-teal-950/25"
              />
            </Link>
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-semibold tracking-[-0.04em]">Downloads</p>
              <p className="text-[0.65rem] font-semibold tracking-[0.13em] text-teal-700 dark:text-teal-300">
                FOR STUDENTS
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void downloadsQuery.refetch()}
              className="grid h-9 w-9 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition hover:text-teal-700"
              aria-label="Refresh downloads"
            >
              <RefreshCw className={`h-4 w-4 ${downloadsQuery.isFetching ? "animate-spin" : ""}`} />
            </button>
            <UniversalSearch />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="container max-w-[80rem] min-w-0 space-y-4 overflow-x-hidden pt-6 app-bottom-clearance sm:pt-9 lg:pt-10">
        <section className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/45 dark:text-teal-300">
              <FileDown className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-[-0.04em]">College forms</h1>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Official forms and documents from gndec.ac.in — bus pass, ID card, bonafide and more, student-priority sorted.
              </p>
            </div>
          </div>

          <label className="relative mt-5 block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Search forms — bus pass, ID card…"
              className="h-11 w-full rounded-xl border border-input bg-background pl-10 pr-3 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
            />
          </label>
        </section>

        {downloadsQuery.isLoading ? (
          <p className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
            <LoaderCircle className="h-4 w-4 animate-spin" /> Loading official downloads…
          </p>
        ) : downloadsQuery.isError ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-center text-sm text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/25 dark:text-rose-100">
            <p>Could not load the college Downloads page.</p>
            <button
              type="button"
              onClick={() => void downloadsQuery.refetch()}
              className="mt-3 inline-flex min-h-10 items-center rounded-xl bg-teal-700 px-4 text-sm font-bold text-white"
            >
              Try again
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <p className="rounded-2xl border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
            No forms match that search.
          </p>
        ) : (
          <ul className="grid w-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map(link => (
              <li key={link.url} className="min-w-0 max-w-full">
                <a
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="nl-card-hover flex h-full min-w-0 max-w-full items-center gap-2.5 overflow-hidden rounded-2xl border border-border bg-card p-3.5 shadow-sm transition hover:border-teal-700/25 sm:gap-3 sm:p-4"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-muted/60 text-teal-700 dark:text-teal-300">
                    <FileDown className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 overflow-hidden">
                    <span className="block truncate font-semibold leading-5">{link.title}</span>
                    {link.sizeLabel ? (
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">{link.sizeLabel}</span>
                    ) : null}
                  </span>
                  <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </main>

      <AppBottomNav />
    </div>
  );
}
