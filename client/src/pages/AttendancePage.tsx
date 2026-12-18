import { AlertCircle, CalendarDays, CheckCircle2, ClipboardCheck, LoaderCircle, MapPin, UserRound } from "lucide-react";
import { ManualAttendanceDialog, ManualAttendancePromptCard } from "@/components/ManualAttendanceDialog";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import type { AttendanceHistory, AttendanceLeaderboard as AttendanceLeaderboardData, AttendanceLeaderboardScope, AttendanceRecord, AttendanceRecordInput, AttendanceStatus } from "@shared/attendance";
import { BRAND_LOGO_URL } from "@shared/config";
import type { StudentProfile } from "@shared/student-profile";
import type { TimetableResponse, Weekday } from "@shared/timetable";
import { AttendanceLeaderboard } from "@/components/AttendanceLeaderboard";
import { AppBottomNav } from "@/components/AppBottomNav";
import { SubjectWiseAttendance } from "@/components/SubjectWiseAttendance";
import { AttendanceControls } from "@/components/AttendanceControls";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UniversalSearch } from "@/components/UniversalSearch";
import { Slider } from "@/components/ui/slider";
import { AttendanceApiError, DEFAULT_LEADERBOARD_SCOPE, calculateAttendanceSummary, createAttendanceClient, formatLocalAttendanceDate, getAttendanceProfileScope, readAttendanceTarget, readCachedAttendanceHistory, readCachedAttendanceLeaderboard, saveAttendanceTarget, shouldApplyLeaderboardResponse, writeCachedAttendanceHistory, writeCachedAttendanceLeaderboard } from "@/lib/attendance";
import { readStoredStudentProfile, saveStudentProfile } from "@/lib/student-profile-storage";
import { DAY_ORDER, formatRange } from "@/lib/timetable-ui";
import { trpc } from "@/lib/trpc";
import { SEMESTERS, currentSemester, semesterLoadRange } from "@shared/semesters";

const LOCAL_TIMETABLE_KEY = "nextlecture:last-timetable";

function readCachedTimetable() {
  try {
    const raw = localStorage.getItem(LOCAL_TIMETABLE_KEY);
    return raw ? JSON.parse(raw) as TimetableResponse : null;
  } catch {
    return null;
  }
}

function weekdayFor(date: Date): Weekday | null {
  const day = date.getDay();
  return day >= 1 && day <= 5 ? DAY_ORDER[day - 1] : null;
}

function localRecordFromInput(input: AttendanceRecordInput): AttendanceRecord {
  const now = new Date().toISOString();
  return { attendance_date: input.attendanceDate, lecture_key: input.lectureKey, status: input.status, subject: input.subject, teacher: input.teacher || null, venue: input.venue || null, start_minutes: input.startMinutes, end_minutes: input.endMinutes, lecture_type: input.lectureType ?? "unspecified", created_at: now, updated_at: now };
}

export default function AttendancePage() {
  const [profile, setProfile] = useState<StudentProfile | null>(() => readStoredStudentProfile(localStorage));
  const [identityMessage, setIdentityMessage] = useState<string | null>(null);
  const [today] = useState(() => formatLocalAttendanceDate(new Date()));
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [target, setTarget] = useState(() => readAttendanceTarget(localStorage));
  const [history, setHistory] = useState<AttendanceHistory | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyScope, setHistoryScope] = useState("");
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [leaderboardScope, setLeaderboardScope] = useState<AttendanceLeaderboardScope>(DEFAULT_LEADERBOARD_SCOPE);
  const [leaderboard, setLeaderboard] = useState<AttendanceLeaderboardData | null>(null);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [isLoadingLeaderboard, setIsLoadingLeaderboard] = useState(false);
  const [leaderboardRetryAt, setLeaderboardRetryAt] = useState(0);
  const [manualSheetOpen, setManualSheetOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const targetRef = useRef(target);
  const activeProfileScopeRef = useRef("");
  const historyRequestRef = useRef(0);
  const leaderboardRequestRef = useRef(0);
  const client = useMemo(() => createAttendanceClient({ storage: localStorage }), []);
  const profileGroup = profile?.subsection.trim().toUpperCase() ?? "";
  const profileScope = profile ? getAttendanceProfileScope(profile) : "";
  activeProfileScopeRef.current = profileScope;
  const androidIdentityInput = useMemo(() => ({
    crn: profile?.crn ?? "000000",
    branch: profile?.branch ?? "XX",
    studentName: profile?.studentName ?? "Unknown student",
    subsection: profileGroup || "XX",
  }), [profile?.branch, profile?.crn, profile?.studentName, profileGroup]);
  const needsAndroidIdentityRecovery = Boolean(profile && !profile.registrationNumber && /^\d{6,16}$/.test(profile.crn));
  const androidIdentityQuery = trpc.temporarySections.androidRegistration.useQuery(androidIdentityInput, { enabled: needsAndroidIdentityRecovery, retry: 0, staleTime: 6 * 60 * 60 * 1000 });
  const attendanceIdentityReady = !needsAndroidIdentityRecovery || androidIdentityQuery.isError || (androidIdentityQuery.isSuccess && !androidIdentityQuery.data.registrationNumber);
  const dashboardQuery = trpc.timetable.dashboard.useQuery({ group: profileGroup || "ITB2" }, { enabled: Boolean(profileGroup), staleTime: 20 * 60 * 1000, retry: 1 });
  const cachedTimetable = useMemo(readCachedTimetable, []);
  const timetable = dashboardQuery.data?.timetable ?? (cachedTimetable?.timetable.group.code === profileGroup ? cachedTimetable.timetable : null);
  // Marks count per semester (Android Semesters): the running semester's
  // window by default; switching to Semester 1 keeps those marks readable.
  const [selectedSemesterLabel, setSelectedSemesterLabel] = useState(() => currentSemester(today).label);
  const selectedSemester =
    SEMESTERS.find(semester => semester.label === selectedSemesterLabel) ?? currentSemester(today);
  const bounds = useMemo(() => semesterLoadRange(selectedSemester, today), [selectedSemester, today]);

  useEffect(() => { targetRef.current = target; }, [target]);

  useEffect(() => {
    function refreshSavedProfile() {
      const nextProfile = readStoredStudentProfile(localStorage);
      const nextScope = nextProfile ? getAttendanceProfileScope(nextProfile) : "";
      if (nextScope === activeProfileScopeRef.current) return;
      historyRequestRef.current += 1;
      setProfile(nextProfile);
      setHistory(null);
      setHistoryScope("");
      setHistoryError(null);
      setIdentityMessage(null);
      setIsLoadingHistory(false);
      leaderboardRequestRef.current += 1;
      setLeaderboardScope(DEFAULT_LEADERBOARD_SCOPE);
      setLeaderboard(null);
      setLeaderboardError(null);
      setIsLoadingLeaderboard(false);
      setLeaderboardRetryAt(0);
    }
    window.addEventListener("focus", refreshSavedProfile);
    window.addEventListener("storage", refreshSavedProfile);
    return () => {
      window.removeEventListener("focus", refreshSavedProfile);
      window.removeEventListener("storage", refreshSavedProfile);
    };
  }, []);

  useEffect(() => {
    const updateNetworkState = () => setIsOnline(navigator.onLine);
    window.addEventListener("online", updateNetworkState);
    window.addEventListener("offline", updateNetworkState);
    return () => {
      window.removeEventListener("online", updateNetworkState);
      window.removeEventListener("offline", updateNetworkState);
    };
  }, []);

  useEffect(() => {
    historyRequestRef.current += 1;
    setHistory(null);
    setHistoryScope("");
    setHistoryError(null);
    setIsLoadingHistory(false);
    leaderboardRequestRef.current += 1;
    setLeaderboardScope(DEFAULT_LEADERBOARD_SCOPE);
    setLeaderboard(null);
    setLeaderboardError(null);
    setIsLoadingLeaderboard(false);
    setLeaderboardRetryAt(0);
  }, [profileScope]);

  useEffect(() => {
    const recoveredRegistrationNumber = androidIdentityQuery.data?.registrationNumber;
    if (!profile || !recoveredRegistrationNumber || profile.registrationNumber === recoveredRegistrationNumber) return;
    const updated = { ...profile, registrationNumber: recoveredRegistrationNumber, savedAt: Date.now() };
    saveStudentProfile(localStorage, updated);
    client.resetStoredIdentity();
    setProfile(updated);
    setHistory(null);
    leaderboardRequestRef.current += 1;
    setLeaderboard(null);
    setIdentityMessage("Your CRN was matched to the verified student directory. Loading your shared Android attendance history now.");
  }, [androidIdentityQuery.data?.registrationNumber, client, profile]);

  const loadHistory = useCallback(async (opts?: { force?: boolean }) => {
    if (!profile || !attendanceIdentityReady) return;
    const requestScope = profileScope;
    const requestId = ++historyRequestRef.current;
    if (!opts?.force) {
      const cached = readCachedAttendanceHistory(localStorage, requestScope, bounds.from, bounds.to);
      if (cached) {
        setHistory({ ...cached, from: cached.from || bounds.from, to: cached.to || bounds.to, records: Array.isArray(cached.records) ? cached.records : [] });
        setHistoryScope(requestScope);
        setHistoryError(null);
        setIsLoadingHistory(false);
        return;
      }
    }
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const response = await client.getHistory(profile, bounds.from, bounds.to, targetRef.current);
      if (historyRequestRef.current !== requestId || activeProfileScopeRef.current !== requestScope) return;
      const next = { ...response, from: response.from || bounds.from, to: response.to || bounds.to, records: Array.isArray(response.records) ? response.records : [] };
      setHistory(next);
      setHistoryScope(requestScope);
      writeCachedAttendanceHistory(localStorage, requestScope, bounds.from, bounds.to, next);
    } catch (reason) {
      if (historyRequestRef.current !== requestId || activeProfileScopeRef.current !== requestScope) return;
      setHistoryError(reason instanceof Error ? reason.message : "Attendance history could not be loaded.");
    } finally {
      if (historyRequestRef.current === requestId && activeProfileScopeRef.current === requestScope) setIsLoadingHistory(false);
    }
  }, [attendanceIdentityReady, bounds.from, bounds.to, client, profile, profileScope]);

  useEffect(() => { void loadHistory(); }, [loadHistory]);

  const loadLeaderboard = useCallback(async (opts?: { force?: boolean }) => {
    if (!profile || !attendanceIdentityReady || !isOnline) return;
    const requestScope = profileScope;
    const requestId = ++leaderboardRequestRef.current;
    if (!opts?.force) {
      const cached = readCachedAttendanceLeaderboard(localStorage, requestScope, leaderboardScope);
      if (cached) {
        setLeaderboard(cached);
        setLeaderboardError(null);
        setIsLoadingLeaderboard(false);
        return;
      }
    }
    setIsLoadingLeaderboard(true);
    setLeaderboard(null);
    setLeaderboardError(null);
    try {
      const response = await client.getLeaderboard(profile, leaderboardScope);
      if (!shouldApplyLeaderboardResponse(requestId, leaderboardRequestRef.current, requestScope, activeProfileScopeRef.current)) return;
      setLeaderboard(response);
      writeCachedAttendanceLeaderboard(localStorage, requestScope, leaderboardScope, response);
    } catch (reason) {
      if (!shouldApplyLeaderboardResponse(requestId, leaderboardRequestRef.current, requestScope, activeProfileScopeRef.current)) return;
      if (reason instanceof AttendanceApiError && reason.status === 400 && leaderboardScope !== DEFAULT_LEADERBOARD_SCOPE) {
        setLeaderboardScope(DEFAULT_LEADERBOARD_SCOPE);
        setLeaderboardError("That leaderboard view is unavailable. Showing your subsection instead.");
      } else if (reason instanceof AttendanceApiError && reason.status === 429) {
        setLeaderboardRetryAt(Date.now() + 5000);
        setLeaderboardError("Leaderboard requests are busy right now. Please wait a moment before retrying.");
      } else if (reason instanceof AttendanceApiError && reason.status === 503) {
        setLeaderboardError("The leaderboard is temporarily unavailable. Your private attendance tracker remains available.");
      } else {
        setLeaderboardError("The leaderboard could not be loaded. Please try again.");
      }
    } finally {
      if (shouldApplyLeaderboardResponse(requestId, leaderboardRequestRef.current, requestScope, activeProfileScopeRef.current)) setIsLoadingLeaderboard(false);
    }
  }, [attendanceIdentityReady, client, isOnline, leaderboardScope, profile, profileScope]);

  useEffect(() => { void loadLeaderboard(); }, [loadLeaderboard]);

  useEffect(() => {
    if (!leaderboardRetryAt) return;
    const remaining = leaderboardRetryAt - Date.now();
    if (remaining <= 0) {
      setLeaderboardRetryAt(0);
      return;
    }
    const timer = window.setTimeout(() => setLeaderboardRetryAt(0), remaining);
    return () => window.clearTimeout(timer);
  }, [leaderboardRetryAt]);

  const visibleHistory = historyScope === profileScope ? history : null;
  const recordsByKey = useMemo(() => Object.fromEntries((visibleHistory?.records ?? []).map(record => [record.lecture_key, record.status])) as Record<string, AttendanceStatus>, [visibleHistory]);
  const summary = useMemo(() => calculateAttendanceSummary(visibleHistory?.records ?? [], target), [visibleHistory?.records, target]);
  const selectedDateKey = formatLocalAttendanceDate(selectedDate);
  const selectedDay = weekdayFor(selectedDate);
  const selectedLectures = useMemo(() => selectedDay && timetable ? timetable.lectures.filter(lecture => lecture.day === selectedDay) : [], [selectedDay, timetable]);
  const knownSubjects = useMemo(() => {
    if (!timetable) return [] as string[];
    return Array.from(new Set(timetable.lectures.map(lecture => lecture.subject.trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));
  }, [timetable]);

  const dateStrip = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${today}T12:00:00`);
    date.setDate(date.getDate() - (6 - index));
    return date;
  }), [today]);

  function setTargetLocally(value: number[]) {
    setTarget(saveAttendanceTarget(localStorage, value[0] ?? 75));
  }

  function applySynchronizedRecord(record: AttendanceRecordInput, status: AttendanceStatus | null) {
    const mutationScope = profileScope;
    if (activeProfileScopeRef.current !== mutationScope) return;
    setHistory(current => {
      if (activeProfileScopeRef.current !== mutationScope || historyScope !== mutationScope) return current;
      const records = current?.records ?? [];
      const withoutCurrent = records.filter(item => item.lecture_key !== record.lectureKey);
      return { from: current?.from ?? bounds.from, to: current?.to ?? bounds.to, records: status ? [...withoutCurrent, localRecordFromInput({ ...record, status })] : withoutCurrent, summary: current?.summary ?? summary };
    });
    void loadLeaderboard();
  }

  const pct = summary.percentage;
  const ringColor = pct === null ? "stroke-muted" : pct >= target ? "stroke-teal-600 dark:stroke-teal-400" : pct >= target - 10 ? "stroke-amber-500" : "stroke-rose-500";
  const ringBg = "stroke-muted/40";
  const circumference = 2 * Math.PI * 54;
  const dashOffset = pct === null ? circumference : circumference * (1 - Math.min(100, Math.max(0, pct)) / 100);

  return (
    <div className="min-h-screen bg-[#f7f8f6] text-foreground dark:bg-[#101917]">
      <header className="app-topbar">
        <div className="container flex h-16 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/" aria-label="NextLecture home">
              <img src={BRAND_LOGO_URL} alt="NextLecture timetable logo" width={32} height={32} className="h-8 w-8 shrink-0 rounded-xl object-cover shadow-sm shadow-teal-950/25" />
            </Link>
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-semibold tracking-[-0.04em]">Attendance</p>
              <p className="truncate text-[0.65rem] font-semibold tracking-[0.08em] text-teal-700 dark:text-teal-300">
                {profile ? `${profile.studentName} · ${profileGroup}` : "PERSONAL TRACKER"}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <UniversalSearch />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="container max-w-[80rem] pt-5 app-bottom-clearance sm:pt-8 lg:pt-9">
        {!profile ? (
          <section className="mx-auto max-w-xl rounded-3xl border border-border bg-card p-7 text-center shadow-sm">
            <ClipboardCheck className="mx-auto h-7 w-7 text-teal-700 dark:text-teal-300" />
            <h1 className="mt-4 font-display text-3xl font-semibold tracking-[-0.05em]">Set your profile first</h1>
            <p className="mt-3 leading-7 text-muted-foreground">Attendance is personal to your saved GNDEC profile and timetable subsection. Set that up before adding any marks.</p>
            <Link href="/app" className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-teal-700 px-4 text-sm font-bold text-white transition hover:bg-teal-800">Open timetable setup</Link>
          </section>
        ) : (
          <>
            {historyError && (
              <div role="alert" className="mb-4 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/25 dark:text-rose-100">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  <strong>Sync issue.</strong> {historyError}{" "}
                  <button type="button" onClick={() => void loadHistory({ force: true })} className="ml-1 font-bold underline underline-offset-4">Try again</button>
                </span>
              </div>
            )}

            {identityMessage && (
              <p role="status" className="mb-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900 dark:border-teal-900/60 dark:bg-teal-950/30 dark:text-teal-100">
                {identityMessage}
              </p>
            )}

            <div className="mb-5 grid grid-cols-2 gap-2.5" role="group" aria-label="Attendance semester">
              {SEMESTERS.map(semester => {
                const isSelected = semester.label === selectedSemester.label;
                const isCurrent = semester.label === currentSemester(today).label;
                return (
                  <button
                    key={semester.label}
                    type="button"
                    onClick={() => setSelectedSemesterLabel(semester.label)}
                    aria-pressed={isSelected}
                    className={`rounded-2xl border px-4 py-3 text-left transition ${isSelected ? "border-teal-600 bg-teal-50 dark:border-teal-500 dark:bg-teal-950/40" : "border-border bg-card hover:border-teal-400 dark:hover:border-teal-700"}`}
                  >
                    <span className="flex items-center gap-2 text-sm font-bold">
                      {semester.label}
                      {isCurrent && (
                        <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-white">
                          Current
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {semester.start ? "From 07 Jan 2027" : "Up to 06 Jan 2027"}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid items-start gap-5 xl:grid-cols-[23rem_minmax(0,1fr)]">
            {/* Overall attendance — graphical */}
            <section className="nl-enter rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-7 xl:sticky xl:top-24">
              <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8 xl:flex-col xl:gap-6">
                <div className="relative grid h-36 w-36 shrink-0 place-items-center">
                  <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
                    <circle cx="60" cy="60" r="54" fill="none" strokeWidth="10" className={ringBg} />
                    <circle
                      cx="60"
                      cy="60"
                      r="54"
                      fill="none"
                      strokeWidth="10"
                      strokeLinecap="round"
                      className={`${ringColor} transition-[stroke-dashoffset] duration-700 ease-out`}
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    {isLoadingHistory ? (
                      <LoaderCircle className="h-6 w-6 animate-spin text-teal-700" aria-label="Loading" />
                    ) : (
                      <>
                        <p className="font-display text-3xl font-semibold tracking-[-0.06em] tabular-nums">
                          {pct === null ? "—" : `${pct}%`}
                        </p>
                        <p className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-muted-foreground">Overall</p>
                      </>
                    )}
                  </div>
                </div>

                <div className="min-w-0 flex-1 space-y-3 text-center sm:text-left xl:text-center">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">Your attendance</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {summary.markedTotal
                        ? `${selectedSemester.label} · ${summary.present} present · ${summary.absent} absent`
                        : `No lectures marked in ${selectedSemester.label} yet`}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-2xl bg-muted/50 px-3 py-2.5">
                      <p className="text-[0.65rem] font-bold uppercase tracking-[0.1em] text-muted-foreground">Target</p>
                      <p className="mt-0.5 font-display text-xl font-semibold tabular-nums">{target}%</p>
                    </div>
                    <div className="rounded-2xl bg-muted/50 px-3 py-2.5">
                      <p className="text-[0.65rem] font-bold uppercase tracking-[0.1em] text-muted-foreground">Can miss</p>
                      <p className="mt-0.5 font-display text-xl font-semibold tabular-nums">{summary.markedTotal ? summary.affordableMisses : "—"}</p>
                    </div>
                    <div className="rounded-2xl bg-muted/50 px-3 py-2.5">
                      <p className="text-[0.65rem] font-bold uppercase tracking-[0.1em] text-muted-foreground">To target</p>
                      <p className="mt-0.5 font-display text-xl font-semibold tabular-nums">{summary.lecturesToAttend === null ? "—" : summary.lecturesToAttend}</p>
                    </div>
                  </div>
                  {summary.markedTotal > 0 && (
                    <p className="text-xs leading-5 text-muted-foreground">
                      {summary.lecturesToAttend !== null
                        ? `Attend the next ${summary.lecturesToAttend} marked lecture${summary.lecturesToAttend === 1 ? "" : "s"} to reach ${target}%.`
                        : `You can miss ${summary.affordableMisses} more and stay at or above ${target}%.`}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-5 border-t border-border pt-4">
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="attendance-target" className="text-sm font-bold">Personal target</label>
                  <span className="text-sm font-bold text-teal-700 dark:text-teal-300">{target}%</span>
                </div>
                <Slider
                  id="attendance-target"
                  value={[target]}
                  min={50}
                  max={100}
                  step={1}
                  onValueChange={setTargetLocally}
                  className="mt-3"
                  aria-label="Personal attendance target"
                />
                <div className="mt-1.5 flex justify-between text-xs text-muted-foreground">
                  <span>50%</span>
                  <span>75%</span>
                  <span>100%</span>
                </div>
              </div>
            </section>
            <div className="min-w-0">
            {/* Subject-wise */}
            <div className="mb-5">
              <SubjectWiseAttendance records={visibleHistory?.records ?? []} target={target} />
            </div>

            {/* Mark lectures */}
            <section className="mb-5 rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="eyebrow">
                    <CalendarDays className="h-3.5 w-3.5" /> MARK LECTURES
                  </p>
                  <h2 className="mt-1.5 font-display text-xl font-semibold tracking-[-0.04em]">
                    {selectedDate.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}
                  </h2>
                </div>
              </div>

              <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
                {dateStrip.map(date => {
                  const key = formatLocalAttendanceDate(date);
                  const selected = key === selectedDateKey;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedDate(date)}
                      className={`min-w-15 rounded-xl border px-3 py-2 text-center transition ${
                        selected ? "border-teal-700 bg-teal-700 text-white" : "border-border bg-background hover:border-teal-300"
                      }`}
                    >
                      <span className="block text-[0.65rem] font-bold uppercase tracking-wide opacity-80">
                        {date.toLocaleDateString(undefined, { weekday: "short" })}
                      </span>
                      <span className="mt-0.5 block text-lg font-bold">{date.getDate()}</span>
                    </button>
                  );
                })}
              </div>

              {!timetable && (
                <div className="mt-5 rounded-2xl bg-muted/55 px-5 py-8 text-center">
                  <AlertCircle className="mx-auto h-5 w-5 text-muted-foreground" />
                  <p className="mt-3 font-semibold">Timetable not loaded yet</p>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    Open the timetable once while online to load the saved {profileGroup} schedule.
                  </p>
                  <Link href="/app" className="mt-4 inline-flex text-sm font-bold text-teal-700 underline underline-offset-4 dark:text-teal-300">
                    Open timetable
                  </Link>
                </div>
              )}
              {timetable && !selectedDay && (
                <div className="mt-5 rounded-2xl bg-muted/55 px-5 py-8 text-center">
                  <CalendarDays className="mx-auto h-5 w-5 text-muted-foreground" />
                  <p className="mt-3 font-semibold">No weekday lectures on this date</p>
                  <p className="mt-1 text-sm text-muted-foreground">Choose a weekday to mark attendance.</p>
                </div>
              )}
              {timetable && selectedDay && selectedLectures.length === 0 && (
                <div className="mt-5 rounded-2xl bg-muted/55 px-5 py-8 text-center">
                  <CheckCircle2 className="mx-auto h-5 w-5 text-muted-foreground" />
                  <p className="mt-3 font-semibold">No scheduled lectures</p>
                  <p className="mt-1 text-sm text-muted-foreground">Your {profileGroup} timetable has no class here.</p>
                </div>
              )}
              {timetable && selectedLectures.length > 0 && (
                <div className="mt-5 space-y-3">
                  {selectedLectures.map(lecture => (
                    <article key={`${lecture.day}-${lecture.startTime}-${lecture.subject}`} className="rounded-2xl border border-border bg-background p-4">
                      <div className="flex gap-3">
                        <p className="w-15 shrink-0 pt-0.5 text-sm font-bold text-muted-foreground">{lecture.startTime}</p>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-semibold leading-5">{lecture.subject}</h3>
                          <p className="mt-1.5 text-sm text-muted-foreground">{formatRange(lecture)}</p>
                          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
                            {lecture.venue && (
                              <span className="inline-flex items-center gap-1.5">
                                <MapPin className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                                {lecture.venue}
                              </span>
                            )}
                            {lecture.teacher && (
                              <span className="inline-flex items-center gap-1.5">
                                <UserRound className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                                {lecture.teacher}
                              </span>
                            )}
                          </div>
                          <AttendanceControls
                            profile={profile}
                            groupName={profileGroup}
                            attendanceDate={selectedDateKey}
                            lecture={lecture}
                            recordsByKey={recordsByKey}
                            onSynchronized={applySynchronizedRecord}
                          />
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              <div className="mt-5">
                <ManualAttendancePromptCard onClick={() => setManualSheetOpen(true)} />
              </div>
            </section>

            <ManualAttendanceDialog
              open={manualSheetOpen}
              onClose={() => setManualSheetOpen(false)}
              profile={profile}
              groupName={profileGroup}
              subjects={knownSubjects}
              defaultDate={selectedDate}
              onSaved={(record, status) => {
                applySynchronizedRecord(record, status);
                void loadHistory({ force: true });
                void loadLeaderboard({ force: true });
              }}
            />

            {/* Leaderboard last */}
            <AttendanceLeaderboard
              scope={leaderboardScope}
              onScopeChange={scope => {
                if (scope !== leaderboardScope) setLeaderboardScope(scope);
              }}
              leaderboard={leaderboard}
              loading={isLoadingLeaderboard}
              error={leaderboardError}
              retryBlocked={Boolean(leaderboardRetryAt)}
              online={isOnline}
              onRetry={() => void loadLeaderboard()}
            />
            </div>
            </div>
          </>
        )}
      </main>
      <AppBottomNav />
    </div>
  );
}
