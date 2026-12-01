import { Cake, ChevronRight, ExternalLink } from "lucide-react";
import { useMemo } from "react";
import { Link } from "wouter";
import { AppBottomNav } from "@/components/AppBottomNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UniversalSearch } from "@/components/UniversalSearch";
import { prettyFacultyName } from "@/lib/faculty-directory";
import { formatBirthdayLabel, formatNextDate, upcomingFacultyBirthdays } from "@/lib/faculty-birthdays";
import { BRAND_LOGO_URL } from "@shared/config";

export default function FacultyBirthdaysPage() {
  const upcoming = useMemo(() => upcomingFacultyBirthdays(new Date(), 50), []);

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
                WISH THEM WELL
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <UniversalSearch />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="container max-w-xl space-y-4 pt-6 app-bottom-clearance sm:pt-9">
        <section className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/45 dark:text-teal-300">
              <Cake className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-[-0.04em]">Upcoming birthdays</h1>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Teachers with a published date of birth, soonest first. Open a profile to say hello.
              </p>
            </div>
          </div>
        </section>

        {upcoming.length === 0 ? (
          <p className="rounded-2xl border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
            No birthdays available in the directory.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {upcoming.map(item => {
              const name = prettyFacultyName(item.member.name);
              const href = item.member.profile_url ?? `/faculty`;
              return (
                <li key={`${item.member.profile_id}-${item.nextDate}`}>
                  <a
                    href={href}
                    target={item.member.profile_url ? "_blank" : undefined}
                    rel={item.member.profile_url ? "noreferrer" : undefined}
                    className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-sm transition hover:border-teal-700/25 sm:p-4"
                  >
                    {item.member.image_url ? (
                      <img
                        src={item.member.image_url}
                        alt=""
                        className="h-12 w-12 shrink-0 rounded-full object-cover bg-muted"
                        loading="lazy"
                      />
                    ) : (
                      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-teal-50 text-sm font-bold text-teal-800 dark:bg-teal-950/50 dark:text-teal-200">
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
                        {item.turningAge > 0 ? ` · turning ${item.turningAge}` : ""}
                      </span>
                      <span className="mt-1 block text-xs font-bold text-teal-700 dark:text-teal-300">
                        {formatBirthdayLabel(item)} · {formatNextDate(item.nextDate)}
                      </span>
                    </span>
                    {item.member.profile_url ? (
                      <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    )}
                  </a>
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
