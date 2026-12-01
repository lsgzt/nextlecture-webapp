import { ExternalLink, FileText, LoaderCircle, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { AppBottomNav } from "@/components/AppBottomNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UniversalSearch } from "@/components/UniversalSearch";
import { BRAND_LOGO_URL } from "@shared/config";

type CatalogPaper = {
  id: string;
  session: string;
  sortKey?: number;
  title: string;
  fileName: string;
  pdfUrl: string;
  downloadUrl: string;
};

type Catalog = {
  sourceFolderUrl?: string;
  papers: CatalogPaper[];
};

export default function PreviousPapersPage() {
  const [query, setQuery] = useState("");
  const [papers, setPapers] = useState<CatalogPaper[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    import("@/data/previous-year-papers.json")
      .then(mod => {
        if (cancelled) return;
        const data = (mod as { default?: Catalog } & Catalog).default ?? (mod as Catalog);
        const list = Array.isArray(data.papers) ? data.papers : [];
        setPapers(list);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Could not load the paper catalog on this device.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    if (!papers) return [];
    const q = query.trim().toLowerCase();
    if (!q) return papers;
    return papers.filter(
      paper =>
        paper.title.toLowerCase().includes(q) ||
        paper.fileName.toLowerCase().includes(q) ||
        paper.session.toLowerCase().includes(q)
    );
  }, [papers, query]);

  /** Group consecutive papers by session for the unfiltered (or filtered) list. */
  const groups = useMemo(() => {
    const map = new Map<string, CatalogPaper[]>();
    for (const paper of filtered) {
      const list = map.get(paper.session) ?? [];
      list.push(paper);
      map.set(paper.session, list);
    }
    // Preserve catalog order: first appearance of session in filtered list
    const order: string[] = [];
    for (const paper of filtered) {
      if (!order.includes(paper.session)) order.push(paper.session);
    }
    return order.map(session => ({ session, papers: map.get(session) ?? [] }));
  }, [filtered]);

  return (
    <div className="min-h-screen bg-[#f7f8f6] text-foreground dark:bg-[#101917]">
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
              <p className="truncate font-display text-lg font-semibold tracking-[-0.04em]">Previous year papers</p>
              <p className="text-[0.65rem] font-semibold tracking-[0.13em] text-teal-700 dark:text-teal-300">
                PYQ ARCHIVE
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <UniversalSearch />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="container max-w-xl space-y-4 pt-5 app-bottom-clearance sm:pt-8">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Search subject, course code, year…"
            className="h-12 w-full rounded-2xl border border-border bg-card pl-10 pr-3 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
          />
        </label>

        {papers ? (
          <p className="text-xs font-medium text-muted-foreground">
            {filtered.length.toLocaleString()} paper{filtered.length === 1 ? "" : "s"}
            {query.trim() ? " matching your search" : " · newest exam sessions first"}
          </p>
        ) : null}

        {loadError ? (
          <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-center text-sm text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/25 dark:text-rose-100">
            {loadError}
          </p>
        ) : !papers ? (
          <p className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
            <LoaderCircle className="h-4 w-4 animate-spin" /> Loading paper catalog…
          </p>
        ) : filtered.length === 0 ? (
          <p className="rounded-2xl border border-border bg-card px-4 py-10 text-center text-sm text-muted-foreground">
            No papers match that search.
          </p>
        ) : (
          <div className="space-y-5">
            {groups.map(group => (
              <section key={group.session}>
                <h2 className="mb-2 px-0.5 text-sm font-bold text-teal-700 dark:text-teal-300">{group.session}</h2>
                <ul className="space-y-2">
                  {group.papers.map(paper => (
                    <li key={paper.id}>
                      <a
                        href={paper.pdfUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-start gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-sm transition hover:border-teal-700/25"
                      >
                        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300">
                          <FileText className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold leading-5 text-foreground">{paper.title}</span>
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground">{paper.fileName}</span>
                        </span>
                        <ExternalLink className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </main>

      <AppBottomNav />
    </div>
  );
}
