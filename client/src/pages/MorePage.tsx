import { BookOpenText, Cake, CalendarRange, ChevronRight, FileDown, FileText, UserPlus, UserRound, UsersRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { AppBottomNav } from "@/components/AppBottomNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UniversalSearch } from "@/components/UniversalSearch";
import { BRAND_LOGO_URL } from "@shared/config";
import type { StudentProfile } from "@shared/student-profile";
import { getCollegeEmail, isClassRepresentative } from "@/lib/student-profile-display";
import { readStoredStudentProfile } from "@/lib/student-profile-storage";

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

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "";
  return `${first}${last}`.toUpperCase();
}

/** The saved student profile, refreshed when the tab regains focus or storage changes. */
function useStoredStudentProfile(): StudentProfile | null {
  const [profile, setProfile] = useState<StudentProfile | null>(() => readStoredStudentProfile(localStorage));
  useEffect(() => {
    const refresh = () => setProfile(readStoredStudentProfile(localStorage));
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return profile;
}

/** Top-of-page identity card: who the saved profile says you are. */
function ProfileCard() {
  const profile = useStoredStudentProfile();

  if (!profile) {
    return (
      <Link
        href="/app"
        className="nl-card-hover group mb-6 flex items-center gap-3.5 rounded-3xl border border-dashed border-border bg-card p-5 shadow-sm transition hover:border-teal-700/30 sm:p-6"
      >
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-teal-50 text-teal-700 dark:bg-teal-950/45 dark:text-teal-300">
          <UserRound className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-base font-semibold tracking-[-0.02em] text-foreground">Your student profile</span>
          <span className="mt-0.5 block text-sm leading-5 text-muted-foreground">
            No profile saved yet — set one up in the timetable and it will show up here.
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>
    );
  }

  const subtitle = [profile.branch, profile.section ? `Section ${profile.section}` : null]
    .filter(Boolean)
    .join(" · ");
  const fields = [
    { label: "CRN", value: profile.crn },
    { label: "Branch", value: profile.branch },
    { label: "Section", value: profile.section },
    { label: "Subsection", value: profile.subsection },
    { label: "Mentoring group", value: profile.mentoringGroup },
    { label: "Mentor", value: profile.mentorName },
    { label: "Mail", value: getCollegeEmail(profile) },
    { label: "Venue", value: profile.venue },
    { label: "Class coordinator", value: profile.classCoordinator ?? null },
  ].filter((field): field is { label: string; value: string } => Boolean(field.value?.trim()));

  return (
    <section className="nl-enter mb-6 rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6" aria-label="Your student profile">
      <div className="flex items-center gap-3.5">
        <span
          className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-teal-600 font-display text-base font-bold text-white shadow-sm shadow-teal-950/25 dark:bg-teal-500"
          aria-hidden="true"
        >
          {initialsOf(profile.studentName)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="max-w-full truncate font-display text-lg font-semibold tracking-[-0.03em] text-foreground">
              {profile.studentName}
            </p>
            {isClassRepresentative(profile) && (
              <span className="shrink-0 rounded-full bg-teal-100 px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-teal-800 dark:bg-teal-900/70 dark:text-teal-100">
                Class Representative
              </span>
            )}
          </div>
          {subtitle && <p className="mt-0.5 truncate text-sm text-muted-foreground">{subtitle}</p>}
        </div>
      </div>

      {fields.length > 0 && (
        <>
          <div className="my-4 h-px bg-border" aria-hidden="true" />
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5 sm:grid-cols-3 lg:grid-cols-4">
            {fields.map(field => (
              <div key={field.label} className="min-w-0">
                <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-muted-foreground">{field.label}</dt>
                <dd className="mt-0.5 truncate text-sm font-semibold text-foreground" title={field.value}>
                  {field.value}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}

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
        <ProfileCard />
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
