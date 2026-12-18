import { Cake, ChevronRight, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { AppBottomNav } from "@/components/AppBottomNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UniversalSearch } from "@/components/UniversalSearch";
import { prettyFacultyName } from "@/lib/faculty-directory";
import {
  birthdayWishFor,
  formatShortDay,
  upcomingFacultyBirthdays,
  type FacultyBirthday,
} from "@/lib/faculty-birthdays";
import { BRAND_LOGO_URL } from "@shared/config";

function HeroCard({ item, fullWidth }: { item: FacultyBirthday; fullWidth?: boolean }) {
  const name = prettyFacultyName(item.member.name);
  const badge =
    item.daysUntil === 0 ? "TODAY" : item.daysUntil === 1 ? "TOMORROW" : `IN ${item.daysUntil} DAYS`;
  const wish = birthdayWishFor(item.member.name);
  // Fixed width + fixed height so multi-card carousel slides are always equal.
  const widthClass = fullWidth ? "w-full" : "w-[min(100%,20.5rem)]";
  return (
    <Link
      href={`/faculty?id=${encodeURIComponent(item.member.profile_id)}`}
      className={`block shrink-0 snap-center ${widthClass}`}
    >
      <article className="relative flex h-[13.75rem] flex-col overflow-hidden rounded-3xl border border-teal-700/20 bg-gradient-to-br from-teal-700 via-teal-800 to-amber-900 p-5 text-white shadow-lg shadow-teal-950/20">
        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-full bg-white/20 px-2.5 py-1 text-[0.65rem] font-bold tracking-[0.12em]">
            {badge}
          </span>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-white/90">
            <Cake className="h-3.5 w-3.5" aria-hidden="true" />
            {formatShortDay(item.nextDate)}
          </span>
          <ChevronRight className="ml-auto h-4 w-4 opacity-80" aria-hidden="true" />
        </div>
        <div className="mt-4 flex min-h-0 flex-1 items-center gap-3">
          {item.member.image_url ? (
            <img
              src={item.member.image_url}
              alt=""
              className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-white/30"
              loading="lazy"
            />
          ) : (
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white/15 text-base font-bold">
              {name
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map(w => w[0])
                .join("")}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-lg font-semibold tracking-[-0.03em] sm:text-xl">{name}</h2>
            <p className="mt-0.5 truncate text-sm font-semibold text-teal-100">
              Turning {item.turningAge > 0 ? item.turningAge : "—"}
            </p>
            <p className="mt-0.5 truncate text-xs text-white/75">
              {item.member.designation}
              {item.member.department ? ` · ${item.member.department}` : ""}
            </p>
          </div>
        </div>
        <p className="mt-3 line-clamp-2 shrink-0 text-sm italic leading-5 text-white/85">“{wish}”</p>
      </article>
    </Link>
  );
}

export default function FacultyBirthdaysPage() {
  const [query, setQuery] = useState("");
  const upcoming = useMemo(() => upcomingFacultyBirthdays(new Date(), 80), []);

  const heroGroup = useMemo(() => {
    if (upcoming.length === 0) return [] as FacultyBirthday[];
    const firstDay = upcoming[0].daysUntil;
    return upcoming.filter(item => item.daysUntil === firstDay);
  }, [upcoming]);

  const rest = useMemo(() => {
    if (heroGroup.length === 0) return upcoming;
    const heroIds = new Set(heroGroup.map(item => item.member.profile_id));
    return upcoming.filter(item => !heroIds.has(item.member.profile_id));
  }, [heroGroup, upcoming]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = [...heroGroup, ...rest];
    if (!q) return rest;
    return pool.filter(item => {
      const name = prettyFacultyName(item.member.name).toLowerCase();
      return (
        name.includes(q) ||
        item.member.name.toLowerCase().includes(q) ||
        item.member.department.toLowerCase().includes(q) ||
        (item.member.designation ?? "").toLowerCase().includes(q)
      );
    });
  }, [heroGroup, query, rest]);

  const searching = query.trim().length > 0;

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
              <p className="truncate font-display text-lg font-semibold tracking-[-0.04em]">Faculty Birthday</p>
              <p className="text-[0.65rem] font-semibold tracking-[0.13em] text-teal-700 dark:text-teal-300">
                UPCOMING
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
          <p className="eyebrow">FACULTY BIRTHDAYS</p>
          <h1 className="mt-2.5 font-display text-3xl font-semibold tracking-[-0.055em] sm:text-4xl lg:text-[2.6rem]">Whose day is coming up?</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">Upcoming faculty birthdays across GNDEC — tap a card to open their profile.</p>
        </div>
        {!searching && heroGroup.length > 0 ? (
          <section>
            <div className="-mx-1 flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {heroGroup.map(item => (
                <HeroCard key={item.member.profile_id} item={item} fullWidth={heroGroup.length === 1} />
              ))}
            </div>
            {heroGroup.length > 1 ? (
              <p className="mt-2 text-center text-xs text-muted-foreground">
                Swipe for {heroGroup.length} birthdays on this day
              </p>
            ) : null}
          </section>
        ) : null}

        <label className="relative block">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Type name or department"
            className="h-12 w-full rounded-2xl border border-border bg-card pl-10 pr-3 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
          />
        </label>

        {filtered.length === 0 ? (
          <p className="rounded-2xl border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
            {searching ? "No birthdays match that search." : "No birthdays available in the directory."}
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map(item => {
              const name = prettyFacultyName(item.member.name);
              return (
                <li key={`${item.member.profile_id}-${item.nextDate}`}>
                  <Link
                    href={`/faculty?id=${encodeURIComponent(item.member.profile_id)}`}
                    className="nl-card-hover flex h-full min-w-0 items-center gap-3 rounded-2xl border border-border bg-card px-3.5 py-3 shadow-sm transition hover:border-teal-700/25"
                  >
                    {item.member.image_url ? (
                      <img
                        src={item.member.image_url}
                        alt=""
                        className="h-11 w-11 shrink-0 rounded-full object-cover bg-muted"
                        loading="lazy"
                      />
                    ) : (
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-teal-50 text-xs font-bold text-teal-800 dark:bg-teal-950/50 dark:text-teal-200">
                        {name
                          .split(/\s+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map(w => w[0])
                          .join("")}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{name}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {item.member.department}
                        {item.turningAge > 0 ? ` · turns ${item.turningAge}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-bold text-teal-700 dark:text-teal-300">
                      {formatShortDay(item.nextDate)}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      <AppBottomNav />
    </div>
  );
}
