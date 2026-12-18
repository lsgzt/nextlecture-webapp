import { CalendarRange, School, Trophy } from "lucide-react";
import { useMemo } from "react";
import { Link } from "wouter";
import { AppBottomNav } from "@/components/AppBottomNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UniversalSearch } from "@/components/UniversalSearch";
import { BRAND_LOGO_URL } from "@shared/config";
import { localIsoDate } from "@shared/exams";
import {
  academicEventsByMonth,
  daysBetweenIso,
  nextAcademicEvent,
  TEACHING_DAYS_BY_MONTH,
  TOTAL_TEACHING_DAYS,
  type AcademicEvent,
  type AcademicEventCategory,
} from "@shared/academic-calendar";

/**
 * Official even-semester 2026-27 academic calendar as a timeline.
 * Ported from the Android app's Event Timeline (More tab); data lives in
 * shared/academic-calendar.ts (Dept. of Applied Sciences circular NPS/05/2494).
 */
const CATEGORY_STYLES: Record<
  AcademicEventCategory,
  { dot: string; rail: string; label: string; chip: string }
> = {
  classes: {
    dot: "bg-teal-600",
    rail: "bg-teal-600/25",
    label: "text-teal-700 dark:text-teal-300",
    chip: "bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-200",
  },
  exam: {
    dot: "bg-rose-600",
    rail: "bg-rose-600/25",
    label: "text-rose-700 dark:text-rose-300",
    chip: "bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200",
  },
  event: {
    dot: "bg-orange-500",
    rail: "bg-orange-500/25",
    label: "text-orange-700 dark:text-orange-300",
    chip: "bg-orange-50 text-orange-800 dark:bg-orange-950/40 dark:text-orange-200",
  },
  admin: {
    dot: "bg-sky-600",
    rail: "bg-sky-600/25",
    label: "text-sky-700 dark:text-sky-300",
    chip: "bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-200",
  },
  vacation: {
    dot: "bg-stone-400",
    rail: "bg-stone-400/30",
    label: "text-muted-foreground",
    chip: "bg-muted text-muted-foreground",
  },
};

const CATEGORY_LABELS: Record<AcademicEventCategory, string> = {
  classes: "Classes",
  exam: "Examination",
  event: "Institute event",
  admin: "Academic admin",
  vacation: "Vacation",
};

function EventRow({
  event,
  isNext,
  isPast,
  isLast,
  daysAway,
}: {
  event: AcademicEvent;
  isNext: boolean;
  isPast: boolean;
  isLast: boolean;
  daysAway: number;
}) {
  const style = CATEGORY_STYLES[event.category];
  return (
    <li className={`flex gap-3.5 sm:gap-4 ${isPast ? "opacity-55" : ""}`}>
      <div className="flex flex-col items-center" aria-hidden="true">
        <span
          className={`shrink-0 rounded-full ${isNext ? "h-3.5 w-3.5 bg-orange-500 ring-4 ring-orange-500/20" : `h-2.5 w-2.5 ${style.dot}`}`}
        />
        {!isLast && <span className={`mt-1 w-0.5 flex-1 rounded-full ${style.rail}`} />}
      </div>
      <article
        className={`nl-card-hover mb-3.5 flex-1 rounded-2xl border p-3.5 shadow-sm transition sm:p-4 ${
          isNext
            ? "border-teal-300 bg-teal-50/70 dark:border-teal-800 dark:bg-teal-950/30"
            : "border-border bg-card"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <p className={`text-xs font-bold tracking-wide ${isNext ? "text-orange-700 dark:text-orange-300" : style.label}`}>
            {event.dateText}
          </p>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[0.65rem] font-bold ${style.chip}`}>
            {CATEGORY_LABELS[event.category]}
          </span>
        </div>
        <h3 className="mt-1.5 font-semibold leading-snug">{event.title}</h3>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{event.detail}</p>
        {isNext && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-orange-700 dark:text-orange-300">
            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
            {daysAway === 0 ? "Today" : daysAway === 1 ? "Tomorrow" : `In ${daysAway} days`}
          </p>
        )}
      </article>
    </li>
  );
}

export default function EventTimelinePage() {
  const todayIso = localIsoDate(new Date());
  const nextEvent = useMemo(() => nextAcademicEvent(todayIso), [todayIso]);
  const monthGroups = useMemo(() => academicEventsByMonth(), []);
  const maxTeachingDays = Math.max(...TEACHING_DAYS_BY_MONTH.map(row => row.days));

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
              <p className="truncate font-display text-lg font-semibold tracking-[-0.04em]">Event Timeline</p>
              <p className="text-[0.65rem] font-semibold tracking-[0.13em] text-teal-700 dark:text-teal-300">
                ACADEMIC CALENDAR
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <UniversalSearch />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="container max-w-[80rem] space-y-5 pt-5 app-bottom-clearance sm:pt-8 lg:pt-9">
        <div className="nl-enter">
          <p className="eyebrow">ACADEMIC CALENDAR</p>
          <h1 className="mt-2.5 font-display text-3xl font-semibold tracking-[-0.055em] sm:text-4xl lg:text-[2.6rem]">
            Event Timeline
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
            Even semester 2026-27 · B. Tech Semester 2 · Dept. of Applied Sciences
          </p>
        </div>

        <section className="nl-enter rounded-2xl border border-teal-200/70 bg-teal-50/70 p-4 dark:border-teal-900/60 dark:bg-teal-950/25 sm:p-5">
          <h2 className="flex items-center gap-2.5 font-display text-lg font-semibold tracking-[-0.03em]">
            <School className="h-5 w-5 shrink-0 text-teal-700 dark:text-teal-300" aria-hidden="true" />
            Academic Calendar — January to June 2027
          </h2>
          <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
            This academic calendar is subject to change in view of the Punjab Legislative Assembly Elections 2027.
          </p>
        </section>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <section className="nl-enter order-2 lg:order-1" aria-label="Semester timeline">
            <h2 className="mb-3 px-0.5 font-display text-xl font-semibold tracking-[-0.04em]">Semester timeline</h2>
            {monthGroups.map(group => (
              <div key={group.month} className="mb-6 last:mb-0">
                <h3 className="mb-3 px-0.5 text-sm font-bold text-teal-700 dark:text-teal-300">{group.month}</h3>
                <ol>
                  {group.events.map((event, index) => {
                    const isNext =
                      nextEvent !== null &&
                      event.title === nextEvent.title &&
                      event.sortDate === nextEvent.sortDate;
                    const isLast =
                      index === group.events.length - 1 && group === monthGroups[monthGroups.length - 1];
                    return (
                      <EventRow
                        key={`${event.sortDate}-${event.title}`}
                        event={event}
                        isNext={isNext}
                        isPast={event.sortDate < todayIso && !isNext}
                        isLast={isLast}
                        daysAway={Math.max(0, daysBetweenIso(todayIso, event.sortDate))}
                      />
                    );
                  })}
                </ol>
              </div>
            ))}
          </section>

          <aside className="nl-enter order-1 space-y-4 lg:order-2 lg:sticky lg:top-24" aria-label="Teaching days">
            <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
              <h2 className="font-display text-lg font-semibold tracking-[-0.03em]">Teaching days</h2>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                A half day (second-half holiday) counts as 0.5 day; shortfalls are covered through extra classes.
              </p>
              <ul className="mt-3.5 space-y-2.5">
                {TEACHING_DAYS_BY_MONTH.map(row => (
                  <li key={row.month} className="flex items-center gap-3 text-sm">
                    <span className="w-20 shrink-0">{row.month}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-teal-600/15" aria-hidden="true">
                      <span
                        className="block h-full rounded-full bg-teal-600"
                        style={{ width: `${Math.round((row.days / maxTeachingDays) * 100)}%` }}
                      />
                    </span>
                    <span className="w-8 shrink-0 text-right font-bold tabular-nums">
                      {Number.isInteger(row.days) ? row.days : row.days}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3.5 text-right text-sm font-bold text-teal-700 dark:text-teal-300">
                Total: {TOTAL_TEACHING_DAYS} teaching days
              </p>
            </section>

            <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
              <h2 className="flex items-center gap-2 font-display text-base font-semibold tracking-[-0.03em]">
                <CalendarRange className="h-4.5 w-4.5 text-teal-700 dark:text-teal-300" aria-hidden="true" />
                About this calendar
              </h2>
              <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                Source: Academic Calendar for Even Semester 2026-27 issued by the Dept. of Applied Sciences, GNDEC
                Ludhiana. Admission desk duty runs from 01 Jan 2027 until the last date of admission.
              </p>
            </section>
          </aside>
        </div>
      </main>

      <AppBottomNav />
    </div>
  );
}
