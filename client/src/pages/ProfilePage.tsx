import { BRAND_LOGO_URL } from "@shared/config";
import { Check, ChevronRight, IdCard, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { AppBottomNav } from "@/components/AppBottomNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UniversalSearch } from "@/components/UniversalSearch";
import {
  getStudentProfileDetailFields,
  initialsOf,
  isClassRepresentative,
} from "@/lib/student-profile-display";
import { readStoredStudentProfile } from "@/lib/student-profile-storage";
import {
  clearStudentUrn,
  normalizeUrn,
  readStudentExtras,
  saveStudentUrn,
  type StudentExtras,
} from "@/lib/student-extras-storage";

/** The saved timetable profile, refreshed when the tab regains focus or storage changes. */
function useStoredStudentProfile() {
  const [profile, setProfile] = useState(() => readStoredStudentProfile(localStorage));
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

function formatSavedDate(epochMs: number | null): string | null {
  if (!epochMs) return null;
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(epochMs));
}

/**
 * The URN (University Roll Number) cannot be fetched from any college source,
 * so the student types it in and it is kept in localStorage on this device only.
 */
function UrnCard() {
  const [extras, setExtras] = useState<StudentExtras>(() => readStudentExtras(localStorage));
  const [draft, setDraft] = useState(() => readStudentExtras(localStorage).urn ?? "");
  const [justSaved, setJustSaved] = useState(false);

  const normalizedDraft = normalizeUrn(draft);
  const unchanged = normalizedDraft === (extras.urn ?? "");
  const savedDate = formatSavedDate(extras.updatedAt);

  function handleSave() {
    try {
      const saved = saveStudentUrn(localStorage, draft);
      setExtras(saved);
      setDraft(saved.urn ?? "");
      setJustSaved(true);
    } catch {
      setJustSaved(false);
    }
  }

  function handleClear() {
    setExtras(clearStudentUrn(localStorage));
    setDraft("");
    setJustSaved(false);
  }

  return (
    <section className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6" aria-label="University Roll Number">
      <div className="flex items-center gap-3.5">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-teal-50 text-teal-700 dark:bg-teal-950/45 dark:text-teal-300">
          <IdCard className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-foreground">University Roll Number</h2>
          <p className="text-sm text-muted-foreground">URN · saved only on this device</p>
        </div>
      </div>

      <p className="mt-4 text-sm leading-6 text-muted-foreground">
        Your URN isn&rsquo;t published in any feed NextLecture can fetch, so you add it yourself.
        It stays in this browser&rsquo;s storage on this device — it is never uploaded anywhere.
      </p>

      {extras.urn && (
        <div className="mt-4 rounded-2xl border border-teal-200/80 bg-teal-50/70 px-4 py-3 dark:border-teal-900 dark:bg-teal-950/30">
          <p className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-teal-800 dark:text-teal-200">Saved URN</p>
          <p className="mt-1 truncate font-display text-xl font-semibold tracking-[-0.02em] text-teal-950 dark:text-teal-50" title={extras.urn}>
            {extras.urn}
          </p>
          {savedDate && (
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-teal-800/80 dark:text-teal-100/70">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              On this device{savedDate ? ` · saved ${savedDate}` : ""}
            </p>
          )}
        </div>
      )}

      <form
        className="mt-4"
        onSubmit={event => {
          event.preventDefault();
          if (!unchanged && normalizedDraft) handleSave();
        }}
      >
        <label htmlFor="student-urn" className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-muted-foreground">
          Your URN
        </label>
        <input
          id="student-urn"
          type="text"
          value={draft}
          onChange={event => {
            setDraft(event.target.value.slice(0, 32));
            setJustSaved(false);
          }}
          placeholder="e.g. 241198707"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="mt-1.5 h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm font-medium text-foreground placeholder:text-muted-foreground/60 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
        />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={!normalizedDraft || unchanged}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            {justSaved ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
            {justSaved ? "Saved" : "Save URN"}
          </button>
          {extras.urn && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex min-h-10 items-center rounded-xl border border-border bg-card px-4 text-sm font-semibold text-muted-foreground transition hover:border-red-300 hover:text-red-700 active:scale-[0.98] dark:hover:border-red-800 dark:hover:text-red-300"
            >
              Remove
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

export default function ProfilePage() {
  const profile = useStoredStudentProfile();
  const detailFields = useMemo(
    () => (profile ? getStudentProfileDetailFields(profile).filter(field => field.value?.trim()) : []),
    [profile],
  );

  const subtitle = profile
    ? [profile.branch, profile.section ? `Section ${profile.section}` : null].filter(Boolean).join(" · ")
    : "";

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
              <p className="truncate font-display text-lg font-semibold tracking-[-0.04em]">Profile</p>
              <p className="text-[0.65rem] font-semibold tracking-[0.13em] text-teal-700 dark:text-teal-300">
                STUDENT DETAILS
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <UniversalSearch />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="container max-w-[64rem] space-y-5 pt-6 app-bottom-clearance sm:pt-9">
        {profile ? (
          <>
            <section className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6" aria-label="Your student profile">
              <div className="flex items-center gap-3.5">
                <span
                  className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-teal-600 font-display text-lg font-bold text-white shadow-sm shadow-teal-950/25 dark:bg-teal-500"
                  aria-hidden="true"
                >
                  {initialsOf(profile.studentName)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h1 className="max-w-full truncate font-display text-xl font-semibold tracking-[-0.03em] text-foreground">
                      {profile.studentName}
                    </h1>
                    {isClassRepresentative(profile) && (
                      <span className="shrink-0 rounded-full bg-teal-100 px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-teal-800 dark:bg-teal-900/70 dark:text-teal-100">
                        Class Representative
                      </span>
                    )}
                  </div>
                  {subtitle && <p className="mt-0.5 truncate text-sm text-muted-foreground">{subtitle}</p>}
                </div>
              </div>

              <div className="my-5 h-px bg-border" aria-hidden="true" />

              <p className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-muted-foreground">Student details</p>
              <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                {detailFields.map(field => (
                  <div key={field.label} className="min-w-0">
                    <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-muted-foreground">{field.label}</dt>
                    <dd className="mt-0.5 truncate text-sm font-semibold text-foreground" title={field.value ?? undefined}>
                      {field.value}
                    </dd>
                  </div>
                ))}
              </dl>

              <p className="mt-5 text-xs leading-5 text-muted-foreground">
                These details come from your saved timetable profile.{" "}
                <Link href="/app" className="font-semibold text-teal-700 underline-offset-2 transition hover:underline dark:text-teal-300">
                  Update them in the Timetable
                </Link>
              </p>
            </section>
          </>
        ) : (
          <section className="rounded-3xl border border-dashed border-border bg-card p-5 shadow-sm sm:p-6" aria-label="No student profile saved">
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-teal-50 text-teal-700 dark:bg-teal-950/45 dark:text-teal-300">
                <UserRound className="h-6 w-6" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="font-display text-lg font-semibold tracking-[-0.02em] text-foreground">No student profile saved yet</h1>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  Pick your profile in the timetable once and your name, CRN, branch and mentor details will show up here.
                  Your URN below can be added either way.
                </p>
              </div>
              <Link
                href="/app"
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 active:scale-[0.98] dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                Set up in Timetable
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </section>
        )}

        <UrnCard />
      </main>

      <AppBottomNav />
    </div>
  );
}
