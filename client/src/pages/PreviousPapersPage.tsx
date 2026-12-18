import { ExternalLink, FileText, LoaderCircle, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { AppBottomNav } from "@/components/AppBottomNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UniversalSearch } from "@/components/UniversalSearch";
import { BRAND_LOGO_URL } from "@shared/config";
import {
  loadPapersCatalog,
  papersStatusText,
  type CatalogPaper,
  type PapersOrigin,
} from "@/lib/papers-catalog";

type IndexedPaper = CatalogPaper & {
  /** Lowercased original fields joined for phrase search */
  haystack: string;
  /** Hyphen/space/underscore stripped for course-code matching (HSMC101 ≡ HSMC-101) */
  compact: string;
};

const PAGE_SIZE = 80;
const SEARCH_DEBOUNCE_MS = 140;

/** Strip separators so HSMC-101, HSMC_101, HSMC 101, HSMC101 all match. */
function compactKey(value: string): string {
  return value.toLowerCase().replace(/[-_.\s·]+/g, "");
}

function indexPapers(list: CatalogPaper[]): IndexedPaper[] {
  return list.map(paper => {
    const title = paper.title ?? "";
    const fileName = paper.fileName ?? "";
    const session = paper.session ?? "";
    const haystack = `${title}\n${fileName}\n${session}`.toLowerCase();
    const compact = compactKey(`${title} ${fileName} ${session}`);
    return { ...paper, haystack, compact };
  });
}

export default function PreviousPapersPage() {
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [papers, setPapers] = useState<IndexedPaper[] | null>(null);
  const [papersOrigin, setPapersOrigin] = useState<PapersOrigin | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Catalog loads live from the GitHub repo (cached 6h), falling back to the
  // saved copy and finally the bundled list — same chain as the Android app.
  useEffect(() => {
    let cancelled = false;
    loadPapersCatalog()
      .then(result => {
        if (cancelled) return;
        setPapers(indexPapers(result.papers));
        setPapersOrigin(result.origin);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Could not load the paper catalog on this device.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounce search so we don't re-filter 11k rows on every keystroke
  const onSearchChange = useCallback((value: string) => {
    setInput(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setQuery(value);
      setVisibleCount(PAGE_SIZE);
    }, SEARCH_DEBOUNCE_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const filtered = useMemo(() => {
    if (!papers) return [];
    const raw = query.trim().toLowerCase();
    if (!raw) return papers;

    const tokens = raw.split(/\s+/).filter(Boolean);
    const compactQuery = compactKey(raw);

    return papers.filter(paper => {
      // Phrase / multi-word match on original text (sessions, titles)
      if (tokens.every(token => paper.haystack.includes(token))) return true;
      // Course-code style: ignore hyphens/spaces (HSMC101 ↔ HSMC-101)
      if (compactQuery.length >= 2 && paper.compact.includes(compactQuery)) return true;
      return false;
    });
  }, [papers, query]);

  /** Group only the slice we will render — avoids walking the full match set for UI. */
  const visiblePapers = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );

  const groups = useMemo(() => {
    const map = new Map<string, IndexedPaper[]>();
    const order: string[] = [];
    for (const paper of visiblePapers) {
      let list = map.get(paper.session);
      if (!list) {
        list = [];
        map.set(paper.session, list);
        order.push(paper.session);
      }
      list.push(paper);
    }
    return order.map(session => ({ session, papers: map.get(session)! }));
  }, [visiblePapers]);

  const hasMore = visibleCount < filtered.length;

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

      <main className="container max-w-[80rem] space-y-4 pt-5 app-bottom-clearance sm:pt-8 lg:pt-9">
        <div className="nl-enter">
          <p className="eyebrow">PYQ ARCHIVE</p>
          <h1 className="mt-2.5 font-display text-3xl font-semibold tracking-[-0.055em] sm:text-4xl lg:text-[2.6rem]">Previous year papers</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">Search by subject, course code (HSMC101 works too), or exam session — newest sessions first.</p>
        </div>
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={input}
            onChange={event => onSearchChange(event.target.value)}
            placeholder="Search course code, year.."
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="h-12 w-full rounded-2xl border border-border bg-card pl-10 pr-3 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
          />
        </label>

        {papers ? (
          <p className="text-xs font-medium text-muted-foreground">
            {filtered.length.toLocaleString()} paper{filtered.length === 1 ? "" : "s"}
            {query.trim()
              ? ` matching · showing ${Math.min(visibleCount, filtered.length).toLocaleString()}`
              : " · newest exam sessions first"}
            {papersOrigin ? ` · ${papersStatusText(papersOrigin)}` : ""}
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
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {group.papers.map(paper => (
                    <li key={paper.id}>
                      <a
                        href={paper.pdfUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="nl-card-hover flex h-full min-w-0 items-start gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-sm transition hover:border-teal-700/25"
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

            {hasMore ? (
              <button
                type="button"
                onClick={() => setVisibleCount(count => count + PAGE_SIZE)}
                className="flex h-12 w-full items-center justify-center rounded-2xl border border-border bg-card text-sm font-semibold text-teal-800 transition hover:border-teal-700/30 dark:text-teal-200"
              >
                Show more ({(filtered.length - visibleCount).toLocaleString()} left)
              </button>
            ) : null}
          </div>
        )}
      </main>

      <AppBottomNav />
    </div>
  );
}
