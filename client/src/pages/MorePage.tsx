import { BookOpenText, Cake, CalendarRange, ChevronRight, FileDown, FileText, UserPlus, UsersRound } from "lucide-react";
import { Link } from "wouter";
import { AppBottomNav } from "@/components/AppBottomNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UniversalSearch } from "@/components/UniversalSearch";
import { BRAND_LOGO_URL } from "@shared/config";

const MORE_ITEMS = [
  {
    href: "/syllabus",
    title: "Syllabus",
    description: "Subject-wise syllabus with AI help",
    Icon: BookOpenText,
  },
  {
    href: "/papers",
    title: "Previous year papers",
    description: "Past exam papers for practice",
    Icon: FileText,
  },
  {
    href: "/downloads",
    title: "Downloads",
    description: "Bus pass, ID card, bonafide and other college forms",
    Icon: FileDown,
  },
  {
    href: "/faculty-birthdays",
    title: "Faculty Birthday",
    description: "Whose special day is next — wish them well",
    Icon: Cake,
  },
  {
    href: "/friends",
    title: "Friends",
    description: "See when classmates in other sections are free",
    Icon: UserPlus,
  },
  {
    href: "/faculty",
    title: "Faculty members",
    description: "Teacher profiles, contacts and live timetables",
    Icon: UsersRound,
  },
  {
    href: "/event-timeline",
    title: "Event Timeline",
    description: "Even semester 2026-27 academic calendar, month by month",
    Icon: CalendarRange,
  },
] as const;

export default function MorePage() {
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
              <p className="truncate font-display text-lg font-semibold tracking-[-0.04em]">More</p>
              <p className="text-[0.65rem] font-semibold tracking-[0.13em] text-teal-700 dark:text-teal-300">
                RESOURCES
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <UniversalSearch />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="container max-w-[80rem] pt-6 app-bottom-clearance sm:pt-9 lg:pt-10">
        <div className="nl-enter mb-6">
          <p className="eyebrow">RESOURCES</p>
          <h1 className="mt-2.5 font-display text-3xl font-semibold tracking-[-0.055em] sm:text-4xl lg:text-[2.6rem]">More from NextLecture</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">Syllabus help, past papers, college forms and people — everything that does not fit in the main tabs.</p>
        </div>
        <section className="nl-enter grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {MORE_ITEMS.map(({ href, title, description, Icon }) => (
            <Link
              key={href}
              href={href}
              className="nl-card-hover group flex h-full min-w-0 items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm transition hover:border-teal-700/25 hover:shadow-md sm:p-5"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/45 dark:text-teal-300">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-foreground">{title}</span>
                <span className="mt-0.5 block truncate text-sm text-muted-foreground">{description}</span>
              </span>
              <ChevronRight
                className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          ))}
        </section>
      </main>

      <AppBottomNav />
    </div>
  );
}
