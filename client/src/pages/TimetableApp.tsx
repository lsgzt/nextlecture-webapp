import type { Lecture, TimetableResponse, Weekday } from "@shared/timetable";
import { AlertCircle, Award, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, ClipboardCheck, Clock3, CloudOff, Info, LoaderCircle, MapPin, PencilLine, RefreshCw, Search, Sun, UserRound } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { AnnouncementBanner } from "@/components/AnnouncementBanner";
import { AppBottomNav } from "@/components/AppBottomNav";
import { DailyQuoteStrip } from "@/components/DailyQuoteStrip";
import { FacultyCard } from "@/components/FacultyCard";
import { Expandable } from "@/components/Expandable";
import { NoticeBanner } from "@/components/NoticeBanner";
import { StudentProfileSetup } from "@/components/StudentProfileSetup";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UniversalSearch } from "@/components/UniversalSearch";
import { trpc } from "@/lib/trpc";
import { getStudentProfileDetailFields, isClassRepresentative } from "@/lib/student-profile-display";
import {
  detailForGroupCode,
  getInitialGroupDetail,
  readStoredGroupDetail,
  storeGroupDetail,
  type GroupSelectionDetail,
} from "@/lib/timetable-selection";
import { DEPT_BRANCHES, inferDeptSelection, type DeptBranch } from "@shared/dept-groups";
import { DAY_ORDER, enrichTimetableWithMentorProfile, formatLectureType, getTimeParts, getDayLabel, getLecturesForDay, getNextLecture, getTodayLectures, getTomorrowLectures, humanizeDuration, lectureStatus, timeToMinutes } from "@/lib/timetable-ui";
import { readStoredStudentProfile, saveStudentProfile as persistStudentProfile } from "@/lib/student-profile-storage";
import { getLectureTypeStyle } from "@/lib/lecture-type-style";
import {
  alsoFreeLine,
  earlySlotsBefore,
  friendAvailabilityLines,
  friendsAfterDayParts,
  friendsBeforeDayParts,
  friendsFreeWithin,
  lateSlotsAfter,
  minutesToDisplayTime,
  type FriendDay,
  type FriendTextPart,
} from "@/lib/friends";
import { readFriends } from "@/lib/friends-storage";
import { BRAND_LOGO_URL } from "@shared/config";
import type { CampusHoliday } from "@shared/campus";
import type { StudentProfile } from "@shared/student-profile";
import { ANNOUNCEMENTS_SOURCE_URL, listMatchingAnnouncements } from "@shared/announcements";
import {
  activeExamAnnouncement,
  computeExamTimeline,
  longCountdown,
  formatExamDate,
  formatExamTimeRange,
  localIsoDate,
  readExamGroupChoice,
  resolveExamState,
  writeExamGroupChoice,
  type Exam,
  type ExamState,
} from "@shared/exams";

const SELECTED_GROUP_KEY = "nextlecture:selected-group";
const LOCAL_TIMETABLE_KEY = "nextlecture:last-timetable";

type LocalTimetable = TimetableResponse;
type TimelineItem = { kind: "lecture"; lecture: Lecture } | { kind: "free"; startTime: string };
type CollapsedItem = { kind: "lecture"; lecture: Lecture } | { kind: "freeBlock"; start: string; end: string | null };
type ScheduleView = "today" | "tomorrow" | "week";

function getInitialSelection(): GroupSelectionDetail | null {
  const params = new URLSearchParams(window.location.search);
  return getInitialGroupDetail({
    profileSubsection: readStoredStudentProfile(localStorage)?.subsection ?? null,
    routeGroup: params.get("group"),
    routeYear: params.get("year") ? Number(params.get("year")) : null,
    routeBranch: params.get("branch"),
    storedGroup: localStorage.getItem(SELECTED_GROUP_KEY),
    storedDetail: readStoredGroupDetail(localStorage),
  });
}

function safelyReadLocalTimetable() {
  try {
    const raw = localStorage.getItem(LOCAL_TIMETABLE_KEY);
    return raw ? (JSON.parse(raw) as LocalTimetable) : null;
  } catch {
    return null;
  }
}

function safelyReadStudentProfile() {
  return readStoredStudentProfile(localStorage);
}

function getTemporarySectionBranch(group: string | null) {
  const code = (group ?? "").toUpperCase();
  if (/^D\d/.test(code)) return null;
  return (["RAI", "CE", "CS", "EC", "EE", "IT", "ME"] as const).find(branch => code.includes(branch)) ?? null;
}

function greetingForHour(date: Date) {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function isHalfDayCategory(category: string) {
  return category.toLowerCase().includes("half");
}

/** Collapse consecutive free slots into one quiet block, kept in chronological order. */
function collapseTimeline(timeline: TimelineItem[]): CollapsedItem[] {
  const items: CollapsedItem[] = [];
  for (const item of timeline) {
    if (item.kind === "lecture") {
      const previous = items[items.length - 1];
      if (previous && previous.kind === "freeBlock" && previous.end == null) previous.end = item.lecture.startTime;
      items.push({ kind: "lecture", lecture: item.lecture });
    } else {
      const previous = items[items.length - 1];
      if (previous && previous.kind === "freeBlock") continue;
      items.push({ kind: "freeBlock", start: item.startTime, end: null });
    }
  }
  return items;
}

function Freshness({ fetchedAt, freshness, updateError }: { fetchedAt?: number; freshness?: "fresh" | "stale"; updateError?: string | null }) {
  if (!fetchedAt) return null;
  const difference = Math.max(0, Math.round((Date.now() - fetchedAt) / 60_000));
  const label = difference < 1 ? "updated just now" : difference < 60 ? `updated ${difference} min ago` : `updated ${Math.round(difference / 60)} hr ago`;
  const stale = Boolean(updateError) || freshness === "stale";
  return (
    <div className={`flex items-center gap-2 text-xs font-medium ${stale ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground"}`}>
      {stale ? <AlertCircle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />}
      <span>{stale ? "Using last saved timetable" : `Timetable ${label}`}</span>
    </div>
  );
}

const BRANCH_LABELS: Record<DeptBranch, string> = {
  CE: "Civil Engineering",
  CS: "Computer Science & Engineering",
  EC: "Electronics & Communication Engineering",
  EE: "Electrical Engineering",
  IT: "Information Technology",
  ME: "Mechanical Engineering",
  RAI: "Robotics & Artificial Intelligence",
};

function GroupPicker({
  groups,
  selectedGroup,
  selectedYear,
  selectedBranch,
  onSelect,
  onYearChange,
  onBranchChange,
  onClose,
  title = "Select your timetable group",
  eyebrow = "GET STARTED",
}: {
  groups: { code: string; sourceYear: string }[];
  selectedGroup: string | null;
  selectedYear: 1 | 2 | 3 | 4;
  selectedBranch: DeptBranch | null;
  onSelect: (code: string) => void;
  onYearChange: (year: 1 | 2 | 3 | 4) => void;
  onBranchChange: (branch: DeptBranch) => void;
  onClose?: () => void;
  title?: string;
  eyebrow?: string;
}) {
  const [filter, setFilter] = useState("");
  const senior = selectedYear > 1;
  const visibleGroups = groups
    .filter(group => `${group.code} ${group.sourceYear}`.toLowerCase().includes(filter.toLowerCase()))
    .sort((a, b) =>
      !senior && a.code === "ITB2" ? -1 : !senior && b.code === "ITB2" ? 1 : a.code.localeCompare(b.code),
    );

  return (
    <section className="relative mx-auto w-full max-w-xl rounded-[1.75rem] border border-border bg-card p-6 shadow-xl shadow-stone-950/[0.08] sm:p-8">
      {onClose && (
        <button type="button" onClick={onClose} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-xl text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Close group picker">
          <span className="text-lg leading-none">×</span>
        </button>
      )}
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="mt-4 pr-8 font-display text-3xl font-semibold tracking-[-0.055em] sm:text-4xl">{title}</h1>
      <p className="mt-3 leading-7 text-muted-foreground">Your choice stays on this device. The available groups are loaded directly from the official GNDEC timetable.</p>

      <div className="mt-7">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Year</p>
        <div className="mt-2.5 grid grid-cols-4 gap-1.5" role="group" aria-label="Select year">
          {([1, 2, 3, 4] as const).map(year => (
            <button
              key={year}
              type="button"
              onClick={() => onYearChange(year)}
              aria-pressed={selectedYear === year}
              className={`min-h-11 rounded-xl border text-sm font-bold transition ${selectedYear === year ? "border-teal-600 bg-teal-600 text-white shadow-sm" : "border-border bg-background text-foreground hover:border-teal-500 hover:text-teal-800 dark:hover:text-teal-200"}`}
            >
              {year === 1 ? "1st" : year === 2 ? "2nd" : year === 3 ? "3rd" : "4th"}
            </button>
          ))}
        </div>
      </div>

      {senior && (
        <div className="mt-5">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Branch</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Select branch">
            {DEPT_BRANCHES.map(branch => (
              <button
                key={branch}
                type="button"
                onClick={() => onBranchChange(branch)}
                aria-pressed={selectedBranch === branch}
                className={`min-h-10 rounded-full border px-3.5 text-sm font-bold transition ${selectedBranch === branch ? "border-teal-600 bg-teal-600 text-white shadow-sm" : "border-border bg-background text-foreground hover:border-teal-500 hover:text-teal-800 dark:hover:text-teal-200"}`}
              >
                {branch}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{selectedBranch ? BRANCH_LABELS[selectedBranch] : ""}. Seniors load the official department timetable.</p>
        </div>
      )}

      <label className="relative mt-6 block">
        <span className="sr-only">Search timetable groups</span>
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input value={filter} onChange={event => setFilter(event.target.value)} placeholder={senior ? "Search groups, for example D2 CS A" : "Search groups, for example ITB2"} className="h-12 w-full rounded-xl border border-input bg-background pl-11 pr-4 text-sm outline-none transition placeholder:text-muted-foreground focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" />
      </label>
      <div className="mt-4 max-h-75 overflow-y-auto rounded-xl border border-border p-2">
        <div className="grid grid-cols-1 gap-1.5">
          {visibleGroups.map(group => (
            <button key={group.code} type="button" onClick={() => onSelect(group.code)} className={`flex min-h-13 items-center justify-between rounded-lg px-3 text-left transition hover:bg-teal-50 dark:hover:bg-teal-950/30 ${selectedGroup === group.code ? "bg-teal-50 text-teal-900 dark:bg-teal-950/35 dark:text-teal-100" : "text-foreground"}`}>
              <span className="font-semibold">{group.code}</span>
              <span className="max-w-[56%] text-right text-xs leading-4 text-muted-foreground">{senior ? group.sourceYear : group.sourceYear.replace(/^Year\s+/i, "")}</span>
            </button>
          ))}
          {visibleGroups.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted-foreground">{senior ? `No Year ${selectedYear} ${selectedBranch ?? ""} groups match that search yet. The official document may not be published or is being refreshed.` : "No official timetable group matches that search."}</p>}
        </div>
      </div>
    </section>
  );
}

function CompactTime({ time, className = "" }: { time: string; className?: string }) {
  const { clock, meridiem } = getTimeParts(time);
  return (
    <span className={`inline-flex items-baseline gap-0.5 tabular-nums ${className}`.trim()}>
      <span>{clock}</span>
      <span className="text-[0.65em] font-semibold leading-none opacity-75">{meridiem}</span>
    </span>
  );
}

function CompactRange({ startTime, endTime, className = "" }: { startTime: string; endTime: string; className?: string }) {
  return (
    <span className={className}>
      <CompactTime time={startTime} />
      <span className="mx-1 opacity-60">–</span>
      <CompactTime time={endTime} />
    </span>
  );
}

/** Soft banner for a holiday landing today or tomorrow (Android home parity). */
function HolidayBanner({ holiday, whenLabel }: { holiday: CampusHoliday; whenLabel: string }) {
  const halfDay = isHalfDayCategory(holiday.category);
  return (
    <div className={`nl-enter flex items-center gap-3 rounded-2xl border px-4 py-3 ${halfDay ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/25 dark:text-amber-100" : "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/25 dark:text-emerald-100"}`}>
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${halfDay ? "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"}`}>
        <CalendarDays className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[0.65rem] font-bold tracking-[0.12em] opacity-80">{whenLabel}</p>
        <p className="mt-0.5 truncate font-semibold">{holiday.name}</p>
        <p className="text-xs opacity-75">{halfDay ? "Official half-day holiday" : "Official college holiday — no classes scheduled"}</p>
      </div>
      <Link href="/campus?tab=holidays" className="inline-flex shrink-0 items-center gap-0.5 rounded-lg px-2 py-1 text-xs font-bold underline-offset-2 hover:underline">
        Holidays
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}

function FriendRichText({ parts, className = "" }: { parts: FriendTextPart[]; className?: string }) {
  if (parts.length === 0) return null;
  return (
    <p className={className}>
      {parts.map((part, index) =>
        part.bold ? (
          <span key={`${part.text}-${index}`} className="font-bold text-teal-700 dark:text-teal-300">
            {part.text}
          </span>
        ) : (
          <span key={`${part.text}-${index}`}>{part.text}</span>
        )
      )}
    </p>
  );
}

function FriendNote({ lines }: { lines: FriendTextPart[][] }) {
  if (lines.length === 0) return null;
  return (
    <div className="mt-2.5 space-y-1 border-t border-border/60 pt-2.5">
      {lines.map((parts, index) => (
        <FriendRichText
          key={index}
          parts={parts}
          className="text-xs leading-5 text-muted-foreground"
        />
      ))}
    </div>
  );
}

/** One quiet block for a run of consecutive free slots. */
function FreeBlock({ start, end, friendLines = [], alsoFree = null }: { start: string; end: string | null; friendLines?: FriendTextPart[][]; alsoFree?: FriendTextPart[] | null }) {
  return (
    <article className="nl-enter rounded-2xl border border-dashed border-border bg-muted/30 px-4 py-3">
      <div className="flex items-center gap-3">
        <p className="w-14 shrink-0 text-sm font-bold text-muted-foreground"><CompactTime time={start} /></p>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-muted-foreground">Free period</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{end ? <>Until <CompactTime time={end} /></> : "Rest of the timetable"}</p>
          {alsoFree ? (
            <FriendRichText parts={alsoFree} className="mt-1 text-xs leading-5 text-teal-700 dark:text-teal-300" />
          ) : null}
        </div>
      </div>
      <FriendNote lines={friendLines} />
    </article>
  );
}

/** The single, friendly state for a day with no lectures at all. */
function FreeDayCard({ whenLabel }: { whenLabel: string }) {
  return (
    <article className="nl-enter flex flex-col items-center rounded-2xl border border-dashed border-teal-300/70 bg-teal-50/40 px-6 py-10 text-center dark:border-teal-900 dark:bg-teal-950/20">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
        <Sun className="h-6 w-6" aria-hidden="true" />
      </span>
      <h3 className="mt-4 font-display text-2xl font-semibold tracking-[-0.04em]">You are free {whenLabel}</h3>
      <p className="mt-1.5 max-w-sm text-sm leading-6 text-muted-foreground">No lectures are scheduled. Enjoy the breathing room.</p>
    </article>
  );
}

function ScheduleCard({ lecture, now, friendLines = [] }: { lecture: Lecture; now: Date; friendLines?: FriendTextPart[][] }) {
  const status = lectureStatus(lecture, now);
  const typeStyle = getLectureTypeStyle(lecture.lectureType);
  const stateCopy = status === "current" ? "HAPPENING NOW" : status === "past" ? "COMPLETED" : "UP NEXT";
  return (
    <article className={`nl-enter relative overflow-hidden rounded-2xl border p-4 pl-5 transition ${status === "current" ? "border-teal-500 bg-teal-50/75 shadow-md shadow-teal-950/5 dark:border-teal-600 dark:bg-teal-950/35" : status === "past" ? "border-border bg-card/45 opacity-55" : "border-border bg-card"}`}>
      <span className={`absolute inset-y-4 left-0 w-[3px] rounded-full ${typeStyle.edge}`} aria-hidden="true" />
      <div className="flex gap-3">
        <p className="w-14 shrink-0 pt-0.5 text-sm font-bold tracking-[-0.02em] text-muted-foreground"><CompactTime time={lecture.startTime} /></p>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="min-w-0 font-semibold leading-5 text-foreground">{lecture.subject}</h3>
            <span className={`shrink-0 rounded-full px-2 py-1 text-[0.63rem] font-bold tracking-wide ${status === "current" ? "bg-teal-700 text-white" : status === "past" ? "bg-muted text-muted-foreground" : "bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300"}`}>{stateCopy}</span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            {typeStyle.label && <span className={`rounded-full px-2 py-0.5 text-[0.63rem] font-bold tracking-wide ${typeStyle.chipOnCard}`}>{typeStyle.label}</span>}
            <p className="text-sm text-muted-foreground"><CompactRange startTime={lecture.startTime} endTime={lecture.endTime} /></p>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
            {lecture.venue && <span className="inline-flex min-w-0 items-center gap-1.5"><MapPin className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" /><span className="truncate">{lecture.venue}</span></span>}
            {lecture.teacher && <span className="inline-flex min-w-0 items-center gap-1.5"><UserRound className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" /><span className="truncate">{lecture.teacher}</span></span>}
          </div>
          <FriendNote lines={friendLines} />
        </div>
      </div>
    </article>
  );
}


/** Compact row for full-week view — Android parity: time, type edge, subject, teacher only. */
function WeekLectureRow({ lecture }: { lecture: Lecture }) {
  const typeStyle = getLectureTypeStyle(lecture.lectureType);
  return (
    <div className="relative flex gap-3 border-b border-border/70 py-3 last:border-b-0 last:pb-0 first:pt-0">
      <div className="w-[4.35rem] shrink-0">
        <p className="text-[0.8rem] font-bold tabular-nums tracking-[-0.02em] text-teal-700 dark:text-teal-300">
          <CompactTime time={lecture.startTime} />
        </p>
        <p className="mt-0.5 text-[0.7rem] tabular-nums text-muted-foreground">
          <CompactTime time={lecture.endTime} />
        </p>
      </div>
      <span className={`mt-1.5 h-9 w-[3px] shrink-0 rounded-full ${typeStyle.edge}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[0.9rem] font-semibold leading-5 tracking-[-0.01em] text-foreground">{lecture.subject}</p>
        {lecture.teacher ? <p className="mt-0.5 truncate text-sm text-muted-foreground">{lecture.teacher}</p> : null}
      </div>
    </div>
  );
}

function TypeLegend({ lectures }: { lectures: Lecture[] }) {
  const present = new Set(lectures.flatMap(lecture => (lecture.lectureType ? [getLectureTypeStyle(lecture.lectureType).key] : [])));
  if (present.size === 0) return null;
  const legendTypes: Array<{ key: "lecture" | "practical" | "tutorial"; code: string }> = [
    { key: "lecture", code: "L" },
    { key: "practical", code: "P" },
    { key: "tutorial", code: "T" },
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.66rem] font-semibold text-muted-foreground">
      {legendTypes.filter(({ key }) => present.has(key)).map(({ key, code }) => {
        const typeStyle = getLectureTypeStyle(code);
        return (
          <span key={key} className="inline-flex items-center gap-1.5">
            <span className={`nl-type-dot ${typeStyle.dot}`} aria-hidden="true" />
            {typeStyle.label}
          </span>
        );
      })}
    </div>
  );
}

export default function TimetableApp() {
  const [location] = useLocation();
  const [selection, setSelection] = useState<GroupSelectionDetail | null>(getInitialSelection);
  const selectedGroup = selection?.code ?? null;
  const seniorYear =
    selection && (selection.year === 2 || selection.year === 3 || selection.year === 4)
      ? selection.year
      : null;
  const seniorInput =
    seniorYear && selection?.branch ? { year: seniorYear, branch: selection.branch } : undefined;
  const [pickerYear, setPickerYear] = useState<1 | 2 | 3 | 4>(selection?.year ?? 1);
  const [pickerBranch, setPickerBranch] = useState<DeptBranch>(
    selection?.branch ??
      inferDeptSelection(readStoredStudentProfile(localStorage)?.subsection ?? "")?.branch ??
      "IT",
  );
  const [localTimetable, setLocalTimetable] = useState<LocalTimetable | null>(safelyReadLocalTimetable);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(safelyReadStudentProfile);
  const [showProfileSetup, setShowProfileSetup] = useState(() => !safelyReadStudentProfile());
  const [isProfileExpanded, setIsProfileExpanded] = useState(false);
  const [scheduleView, setScheduleView] = useState<ScheduleView>("today");
  const [friends, setFriends] = useState(() => readFriends());
  useEffect(() => {
    function refreshFriends() {
      setFriends(readFriends());
    }
    window.addEventListener("focus", refreshFriends);
    window.addEventListener("storage", refreshFriends);
    return () => {
      window.removeEventListener("focus", refreshFriends);
      window.removeEventListener("storage", refreshFriends);
    };
  }, []);
  const [now, setNow] = useState(() => new Date());
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [showPicker, setShowPicker] = useState(() => !selection);
  function openPicker() {
    if (selection) {
      setPickerYear(selection.year);
      if (selection.branch) setPickerBranch(selection.branch);
    }
    setShowPicker(true);
  }
  const [examState, setExamState] = useState<ExamState | null>(null);
  const [examGroupTick, setExamGroupTick] = useState(0);
  const groupsQuery = trpc.timetable.groups.useQuery(
    pickerYear === 1 ? undefined : { year: pickerYear, branch: pickerBranch },
    { staleTime: 15 * 60 * 1000, refetchOnMount: true, retry: 1 },
  );
  const dashboardQuery = trpc.timetable.dashboard.useQuery(
    { group: selectedGroup ?? "ITB2", ...(seniorInput ?? {}) },
    { enabled: Boolean(selectedGroup), staleTime: 10 * 60 * 1000, refetchOnMount: true, retry: 1 },
  );

  const uniqueFriendGroups = useMemo(
    () => Array.from(new Set(friends.map(friend => friend.group.trim().toUpperCase()).filter(Boolean))),
    [friends]
  );
  const friendTimetableQueries = trpc.useQueries(t =>
    uniqueFriendGroups.map(group => {
      const detail = detailForGroupCode(group);
      const friendSeniorYear =
        detail.year === 2 || detail.year === 3 || detail.year === 4 ? detail.year : null;
      return t.timetable.dashboard(
        {
          group,
          ...(friendSeniorYear && detail.branch
            ? { year: friendSeniorYear, branch: detail.branch }
            : {}),
        },
        { enabled: uniqueFriendGroups.length > 0, staleTime: 10 * 60 * 1000, retry: 1 }
      );
    })
  );

  const noticesQuery = trpc.campus.notices.useQuery(undefined, { staleTime: 15 * 60 * 1000, refetchOnMount: true, retry: 1 });
  const holidaysQuery = trpc.campus.holidays.useQuery(undefined, { staleTime: 30 * 60 * 1000, refetchOnMount: true, retry: 1 });
  const refreshMutation = trpc.timetable.refresh.useMutation();
  const utils = trpc.useUtils();

  useEffect(() => {
    const tick = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(tick);
  }, []);

  // Exam mode: fetch announcements and resolve the active date sheet for this student.
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    (async () => {
      try {
        const response = await fetch(ANNOUNCEMENTS_SOURCE_URL, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
          cache: "no-cache",
        });
        if (!response.ok) return;
        const payload = await response.json();
        if (cancelled) return;
        const profile = studentProfile;
        const audience = profile
          ? { branch: profile.branch, section: profile.section, subsection: profile.subsection }
          : null;
        const matching = listMatchingAnnouncements(payload, audience);
        const active = activeExamAnnouncement(matching);
        if (!active) {
          setExamState(null);
          return;
        }
        const todayIso = localIsoDate(new Date());
        const choice = readExamGroupChoice();
        const resolved = resolveExamState(
          active,
          profile
            ? {
                branch: profile.branch,
                section: profile.section,
                subsection: profile.subsection,
                group: selectedGroup,
              }
            : null,
          todayIso,
          choice,
        );
        if (!cancelled) setExamState(resolved);
      } catch {
        if (!cancelled) setExamState(null);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [studentProfile, selectedGroup, examGroupTick]);

  useEffect(() => {
    const online = () => setIsOnline(true);
    const offline = () => setIsOnline(false);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => { window.removeEventListener("online", online); window.removeEventListener("offline", offline); };
  }, []);

  useEffect(() => {
    if (!dashboardQuery.data) return;
    setLocalTimetable(dashboardQuery.data);
    localStorage.setItem(LOCAL_TIMETABLE_KEY, JSON.stringify(dashboardQuery.data));
  }, [dashboardQuery.data]);

  // Universal search deep links: /app?day=Wednesday jumps to that week day.
  useEffect(() => {
    const day = new URLSearchParams(window.location.search).get("day");
    if (day && (DAY_ORDER as string[]).includes(day)) {
      setScheduleView("week");
      requestAnimationFrame(() => {
        document.getElementById(`week-day-${day}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }, [location]);

  const data = dashboardQuery.data ?? (localTimetable?.timetable.group.code === selectedGroup ? localTimetable : null);
  const groups = groupsQuery.data?.groups ?? (data ? [data.timetable.group] : []);

  // Mentoring cells in the official timetable omit teacher and room. Prefer the
  // mentor name + venue already stored on the student profile for those slots.
  const displayTimetable = useMemo(
    () => enrichTimetableWithMentorProfile(data?.timetable ?? null, studentProfile),
    [data?.timetable, studentProfile],
  );

  // Universal search deep links: /app?group=CODE (optionally &year=2&branch=IT) switches the group.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shared = params.get("group")?.trim().toUpperCase();
    if (shared && groups.some(group => group.code === shared) && shared !== selectedGroup) {
      const detail = detailForGroupCode(
        shared,
        params.get("year") ? Number(params.get("year")) : null,
        params.get("branch"),
      );
      localStorage.setItem(SELECTED_GROUP_KEY, detail.code);
      storeGroupDetail(localStorage, detail);
      setSelection(detail);
      setShowPicker(false);
    }
  }, [location, groups, selectedGroup]);

  const todayLectures = useMemo(() => getTodayLectures(displayTimetable, now), [displayTimetable, now]);
  const tomorrow = useMemo(() => { const value = new Date(now); value.setDate(value.getDate() + 1); return value; }, [now]);
  const tomorrowLectures = useMemo(() => getTomorrowLectures(displayTimetable, now), [displayTimetable, now]);
  const dayTimeline = useMemo<TimelineItem[]>(() => (data?.timetable.timeSlots ?? []).flatMap<TimelineItem>(slot => {
    const scheduled = todayLectures.find(lecture => lecture.startTime === slot);
    if (scheduled) return [{ kind: "lecture" as const, lecture: scheduled }];
    const coveredByLongLecture = todayLectures.some(lecture => timeToMinutes(lecture.startTime) < timeToMinutes(slot) && timeToMinutes(lecture.endTime) > timeToMinutes(slot));
    return coveredByLongLecture ? [] : [{ kind: "free" as const, startTime: slot }];
  }), [data?.timetable.timeSlots, todayLectures]);
  const tomorrowTimeline = useMemo<TimelineItem[]>(() => (data?.timetable.timeSlots ?? []).flatMap<TimelineItem>(slot => {
    const scheduled = tomorrowLectures.find(lecture => lecture.startTime === slot);
    if (scheduled) return [{ kind: "lecture" as const, lecture: scheduled }];
    const coveredByLongLecture = tomorrowLectures.some(lecture => timeToMinutes(lecture.startTime) < timeToMinutes(slot) && timeToMinutes(lecture.endTime) > timeToMinutes(slot));
    return coveredByLongLecture ? [] : [{ kind: "free" as const, startTime: slot }];
  }), [data?.timetable.timeSlots, tomorrowLectures]);
  const next = useMemo(() => getNextLecture(displayTimetable, now), [displayTimetable, now]);
  const examTimeline = useMemo(
    () => (examState && !examState.needsGroupPick ? computeExamTimeline(examState.exams, now) : null),
    [examState, now],
  );
  const examModeActive = Boolean(examState);
  // When schedule is fully readable, hide the exam announcement card; keep it if partial/empty.
  const announcementHideId =
    examState && examState.schedule.exams.length > 0 && examState.schedule.unreadable === 0
      ? examState.announcement.id
      : null;

  const pickExamGroup = (groupName: string) => {
    if (!examState) return;
    writeExamGroupChoice(examState.announcement.id, groupName);
    setExamGroupTick(t => t + 1);
  };

  const examsForView = useMemo(() => {
    if (!examState || examState.needsGroupPick) return [] as Exam[];
    const todayIso = localIsoDate(now);
    const tomorrowIso = localIsoDate(tomorrow);
    if (scheduleView === "today") return examState.exams.filter(e => e.date === todayIso);
    if (scheduleView === "tomorrow") return examState.exams.filter(e => e.date === tomorrowIso);
    // week: next 7 days including today
    const end = new Date(now);
    end.setDate(end.getDate() + 6);
    const endIso = localIsoDate(end);
    return examState.exams.filter(e => e.date >= todayIso && e.date <= endIso);
  }, [examState, scheduleView, now, tomorrow]);
  const temporarySectionBranch = useMemo(() => getTemporarySectionBranch(selectedGroup), [selectedGroup]);
  const profileMatchesSelectedBranch = studentProfile?.branch === temporarySectionBranch;
  const firstName = studentProfile && profileMatchesSelectedBranch ? studentProfile.studentName.trim().split(/\s+/)[0] ?? "" : "";

  const activeTimeline = scheduleView === "today" ? dayTimeline : tomorrowTimeline;
  const hasLectureItems = activeTimeline.some(item => item.kind === "lecture");
  const collapsedItems = useMemo(() => collapseTimeline(activeTimeline), [activeTimeline]);

  const activeWeekday: Weekday | null = useMemo(() => {
    if (scheduleView === "week") return null;
    const base = scheduleView === "tomorrow" ? new Date(now.getTime() + 24 * 60 * 60 * 1000) : now;
    const js = base.getDay();
    return js >= 1 && js <= 5 ? DAY_ORDER[js - 1] : null;
  }, [now, scheduleView]);

  const friendDays: FriendDay[] = useMemo(() => {
    if (!activeWeekday || friends.length === 0) return [];
    const byGroup = new Map<string, { lectures: FriendDay["lectures"]; hasData: boolean }>();
    uniqueFriendGroups.forEach((group, index) => {
      const query = friendTimetableQueries[index];
      const timetable = query?.data?.timetable ?? null;
      if (!timetable) {
        byGroup.set(group, { lectures: [], hasData: false });
        return;
      }
      const dayLectures = getLecturesForDay(timetable, activeWeekday);
      byGroup.set(group, {
        // Group is known if the official timetable returned any lectures for it
        // (even if this weekday is empty — then they are free all day).
        hasData: (timetable.lectures?.length ?? 0) > 0,
        lectures: dayLectures.map(lecture => ({
          startMinutes: timeToMinutes(lecture.startTime),
          endMinutes: timeToMinutes(lecture.endTime),
          lectureType: lecture.lectureType,
        })),
      });
    });
    return friends.map(friend => {
      const group = friend.group.trim().toUpperCase();
      const resolved = byGroup.get(group) ?? { lectures: [], hasData: false };
      return { friend, lectures: resolved.lectures, hasData: resolved.hasData };
    });
  }, [activeWeekday, friendTimetableQueries, friends, uniqueFriendGroups]);

  function friendLinesForWindow(start: string, end: string | null): FriendTextPart[][] {
    if (!end) return [];
    const startMinutes = timeToMinutes(start);
    const endMinutes = timeToMinutes(end);
    const windows = friendsFreeWithin(friendDays, startMinutes, endMinutes);
    return friendAvailabilityLines(windows, startMinutes, endMinutes, minutesToDisplayTime);
  }

  function alsoFreeForWindow(start: string, end: string | null): FriendTextPart[] | null {
    if (!end) return null;
    const startMinutes = timeToMinutes(start);
    const endMinutes = timeToMinutes(end);
    const windows = friendsFreeWithin(friendDays, startMinutes, endMinutes);
    return alsoFreeLine(windows, startMinutes, endMinutes);
  }

  const myFirstStart = useMemo(() => {
    const lectures = scheduleView === "today" ? todayLectures : tomorrowLectures;
    if (!lectures.length) return null;
    return Math.min(...lectures.map(lecture => timeToMinutes(lecture.startTime)));
  }, [scheduleView, todayLectures, tomorrowLectures]);

  const myLastEnd = useMemo(() => {
    const lectures = scheduleView === "today" ? todayLectures : tomorrowLectures;
    if (!lectures.length) return null;
    return Math.max(...lectures.map(lecture => timeToMinutes(lecture.endTime)));
  }, [scheduleView, todayLectures, tomorrowLectures]);

  const earlyFriendParts = useMemo(() => {
    if (myFirstStart == null || scheduleView === "week") return [] as FriendTextPart[];
    return friendsBeforeDayParts(earlySlotsBefore(friendDays, myFirstStart), minutesToDisplayTime);
  }, [friendDays, myFirstStart, scheduleView]);

  const lateFriendParts = useMemo(() => {
    if (myLastEnd == null || scheduleView === "week") return [] as FriendTextPart[];
    return friendsAfterDayParts(lateSlotsAfter(friendDays, myLastEnd), minutesToDisplayTime);
  }, [friendDays, myLastEnd, scheduleView]);

  const holidayToday = useMemo(() => (holidaysQuery.data?.holidays ?? []).find(holiday => holiday.date === localIsoDate(now)) ?? null, [holidaysQuery.data, now]);
  const holidayTomorrow = useMemo(() => (holidaysQuery.data?.holidays ?? []).find(holiday => holiday.date === localIsoDate(tomorrow)) ?? null, [holidaysQuery.data, tomorrow]);
  const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(now);

  function chooseGroup(code: string) {
    const detail =
      pickerYear > 1
        ? detailForGroupCode(code, pickerYear, pickerBranch)
        : { code: code.trim().toUpperCase(), year: 1 as const, branch: null };
    localStorage.setItem(SELECTED_GROUP_KEY, detail.code);
    storeGroupDetail(localStorage, detail);
    setSelection(detail);
    setShowPicker(false);
  }

  function refresh() {
    if (!selectedGroup) return;
    const input = { group: selectedGroup, ...(seniorInput ?? {}) };
    refreshMutation.mutate(input, { onSuccess: result => { setLocalTimetable(result); localStorage.setItem(LOCAL_TIMETABLE_KEY, JSON.stringify(result)); utils.timetable.dashboard.invalidate(input); } });
  }

  function saveStudentProfile(profile: StudentProfile) {
    persistStudentProfile(localStorage, profile);
    const subsection = profile.subsection.trim().toUpperCase();
    if (subsection) {
      const detail: GroupSelectionDetail = { code: subsection, year: 1, branch: null };
      localStorage.setItem(SELECTED_GROUP_KEY, subsection);
      storeGroupDetail(localStorage, detail);
      setSelection(detail);
      setShowPicker(false);
    }
    setStudentProfile(profile);
    setShowProfileSetup(false);
    setIsProfileExpanded(false);
  }

  const heroTypeStyle = next ? getLectureTypeStyle(next.lecture.lectureType) : null;
  const heroTypeLabel = next ? formatLectureType(next.lecture.lectureType) : null;

  return (
    <div className="min-h-screen bg-[#f7f8f6] text-foreground dark:bg-[#101917]">
      <header className="app-topbar">
        <div className="container flex h-16 items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="NextLecture home">
              <img src={BRAND_LOGO_URL} alt="NextLecture timetable logo" width={32} height={32} className="h-8 w-8 shrink-0 rounded-xl object-cover shadow-sm shadow-teal-950/25" />
            </Link>
            <div>
              <Link href="/" className="font-display text-lg font-semibold tracking-[-0.04em]">NextLecture</Link>
              <p className="text-[0.65rem] font-semibold tracking-[0.13em] text-teal-700 dark:text-teal-300">GNDEC TIMETABLE</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <UniversalSearch timetable={data} />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="container max-w-[80rem] pt-4 app-bottom-clearance sm:pt-5 lg:pt-7">
        {!isOnline && (
          <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/25 dark:text-amber-100">
            <CloudOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span><strong>You’re offline.</strong> Showing your last saved timetable where available.</span>
          </div>
        )}

        {temporarySectionBranch && (!profileMatchesSelectedBranch || showProfileSetup) && (
          <StudentProfileSetup branch={temporarySectionBranch} onSaved={saveStudentProfile} onDismiss={() => setShowProfileSetup(false)} />
        )}

        {(holidayToday || holidayTomorrow) && (
          <div className="mb-4 grid grid-cols-1 gap-2">
            {holidayToday && <HolidayBanner holiday={holidayToday} whenLabel={isHalfDayCategory(holidayToday.category) ? "HALF DAY · TODAY" : "HOLIDAY · TODAY"} />}
            {holidayTomorrow && <HolidayBanner holiday={holidayTomorrow} whenLabel={isHalfDayCategory(holidayTomorrow.category) ? "HALF DAY · TOMORROW" : "HOLIDAY · TOMORROW"} />}
          </div>
        )}

        <NoticeBanner notices={noticesQuery.data?.notices ?? []} className="mb-4" />
        <AnnouncementBanner className="mb-4" hideAnnouncementId={announcementHideId} />

        {data?.updateError && (
          <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/25 dark:text-amber-100">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span><strong>Couldn’t update the latest timetable.</strong> Your last working timetable is still available.</span>
          </div>
        )}

        {dashboardQuery.isError && !data && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 dark:border-amber-900/60 dark:bg-amber-950/25">
            <AlertCircle className="h-5 w-5 text-amber-700 dark:text-amber-300" aria-hidden="true" />
            <h2 className="mt-3 font-semibold">We couldn’t load this group.</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">The group may have changed in the official source. Choose another group or fetch again.</p>
            <button type="button" onClick={openPicker} className="mt-4 text-sm font-bold text-teal-700 underline underline-offset-4 dark:text-teal-300">Change timetable group</button>
          </div>
        )}

        {!data && dashboardQuery.isLoading && (
          <section className="rounded-3xl border border-border bg-card p-8 text-center shadow-sm">
            <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-teal-700" aria-hidden="true" />
            <p className="mt-4 font-semibold">Preparing your timetable</p>
            <p className="mt-1 text-sm text-muted-foreground">Loading {selectedGroup} from the official source.</p>
          </section>
        )}

        {data && (
          <>
            {/* Greeting + group / sync controls — the Android status row, web-native. */}
            <section className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="eyebrow">{dateLabel.toUpperCase()}</p>
                <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.055em] sm:text-4xl lg:text-[2.9rem]">
                  {greetingForHour(now)}{firstName ? `, ${firstName}` : ""}.
                </h1>
                <div className="mt-2">
                  <Freshness fetchedAt={data.fetchedAt} freshness={dashboardQuery.data?.freshness ?? "fresh"} updateError={data.updateError ?? (dashboardQuery.isError ? "Could not refresh" : null)} />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openPicker}
                  className="app-header-button"
                  aria-label="Change timetable section"
                >
                  {selectedGroup}
                  <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={refresh}
                  disabled={refreshMutation.isPending || !isOnline}
                  className="app-header-button"
                  aria-label="Refresh timetable"
                >
                  <RefreshCw className={`h-4 w-4 ${refreshMutation.isPending ? "animate-spin" : ""}`} aria-hidden="true" />
                </button>
              </div>
            </section>

            {/* Hero: exam mode takes priority; otherwise next lecture / clear day. */}
            {examModeActive && examState?.needsGroupPick ? (
              <section className="nl-enter mb-4 rounded-[1.5rem] border border-violet-300/70 bg-violet-50/50 p-4 dark:border-violet-900 dark:bg-violet-950/25 sm:rounded-[1.75rem] sm:p-6">
                <p className="text-[0.68rem] font-bold tracking-[0.15em] text-violet-700 dark:text-violet-300">EXAM MODE</p>
                <h2 className="mt-2 font-display text-xl font-semibold tracking-[-0.04em] sm:text-2xl">{examState.announcement.title}</h2>
                <p className="mt-2 text-sm text-muted-foreground">Which group do you sit with? Pick once for this date sheet.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {examState.schedule.groups.map(g => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => pickExamGroup(g)}
                      className="rounded-full bg-violet-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-800"
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </section>
            ) : examModeActive && examTimeline?.featured ? (
              <section className="nl-enter mb-4 rounded-[1.5rem] bg-violet-700 p-4 text-white shadow-xl shadow-violet-950/15 sm:rounded-[1.75rem] sm:p-6 lg:p-8">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[0.68rem] font-bold tracking-[0.15em] text-violet-100">
                    {examTimeline.featured.phase === "ongoing" ? "EXAM ONGOING" : examTimeline.featured.phase === "today" ? "NEXT EXAM TODAY" : "UPCOMING EXAM"}
                  </p>
                  <span className="rounded-full bg-white/13 px-2.5 py-1 text-xs font-semibold text-violet-50">
                    {examTimeline.featured.phase === "ongoing"
                      ? `Ends in ${longCountdown(examTimeline.featured.minutes)}`
                      : `Starts in ${longCountdown(examTimeline.featured.minutes)}`}
                  </span>
                </div>
                <h2 className="mt-3.5 font-display text-[1.65rem] font-semibold leading-none tracking-[-0.055em] sm:text-3xl">{examTimeline.featured.exam.subject}</h2>
                <p className="mt-2.5 text-sm font-semibold text-violet-100/90">
                  {formatExamDate(examTimeline.featured.exam.date, now)} · {formatExamTimeRange(examTimeline.featured.exam.startMinutes, examTimeline.featured.exam.endMinutes)}
                </p>
                {examState?.group && (
                  <p className="mt-2 text-xs text-violet-200">
                    {examState.group}
                    <button type="button" className="ml-2 underline underline-offset-2" onClick={() => { writeExamGroupChoice("", ""); setExamGroupTick(t => t + 1); }}>
                      Change group
                    </button>
                  </p>
                )}
                {examTimeline.upcoming.length > 0 && (
                  <ul className="mt-3.5 space-y-1.5 border-t border-white/15 pt-3.5">
                    {examTimeline.upcoming.slice(0, 4).map((e, i) => (
                      <li key={`${e.date}-${e.subject}-${i}`} className="flex justify-between gap-2 text-sm text-violet-100">
                        <span className="truncate font-medium">{e.subject}</span>
                        <span className="shrink-0 text-violet-200">{formatExamDate(e.date, now)} · {formatExamTimeRange(e.startMinutes, e.endMinutes)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {examState && examState.schedule.unreadable > 0 && (
                  <p className="mt-3 text-xs text-amber-200">{examState.schedule.unreadable} line{examState.schedule.unreadable === 1 ? "" : "s"} on the sheet could not be read.</p>
                )}
              </section>
            ) : examModeActive && examTimeline?.allOver ? (
              <section className="nl-enter mb-4 rounded-[1.5rem] border border-violet-300/70 bg-violet-50/40 px-6 py-10 text-center dark:border-violet-900 dark:bg-violet-950/20 sm:rounded-[1.75rem]">
                <h2 className="font-display text-2xl font-semibold tracking-[-0.04em]">Exams are over</h2>
                <p className="mx-auto mt-1.5 max-w-sm text-sm leading-6 text-muted-foreground">All listed exams have finished. The timetable stays paused until exam mode is turned off on the date sheet.</p>
              </section>
            ) : examModeActive && examState && examState.schedule.exams.length === 0 ? (
              <section className="nl-enter mb-4 rounded-[1.5rem] border border-amber-300/70 bg-amber-50/40 px-6 py-8 text-center dark:border-amber-900 dark:bg-amber-950/20 sm:rounded-[1.75rem]">
                <h2 className="font-display text-xl font-semibold tracking-[-0.04em]">Exam mode is on</h2>
                <p className="mx-auto mt-1.5 max-w-sm text-sm leading-6 text-muted-foreground">The date sheet could not be read. Check the announcement card below for the published schedule.</p>
              </section>
            ) : next ? (
              <section className="nl-enter mb-4 rounded-[1.5rem] bg-teal-700 p-4 text-white shadow-xl shadow-teal-950/15 sm:rounded-[1.75rem] sm:p-6 lg:p-8">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[0.68rem] font-bold tracking-[0.15em] text-teal-100">{next.phase === "current" ? "HAPPENING NOW" : "NEXT LECTURE"}</p>
                  <span className={`rounded-full bg-white/13 px-2.5 py-1 text-xs font-semibold ${next.phase !== "current" && next.dayOffset === 0 ? "text-orange-300" : "text-teal-50"}`}>
                    {next.phase === "current"
                      ? `Ends in ${humanizeDuration(Math.max(0, timeToMinutes(next.lecture.endTime) - (now.getHours() * 60 + now.getMinutes())))}`
                      : next.dayOffset === 0
                        ? `Starts in ${humanizeDuration(Math.max(0, timeToMinutes(next.lecture.startTime) - (now.getHours() * 60 + now.getMinutes())))}`
                        : getDayLabel(next.dayOffset, now)}
                  </span>
                </div>
                <h2 className="mt-3.5 font-display text-[1.65rem] font-semibold leading-none tracking-[-0.055em] sm:text-3xl lg:text-4xl">{next.lecture.subject}</h2>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {heroTypeLabel && heroTypeStyle && <span className={`rounded-full px-2.5 py-1 text-[0.66rem] font-bold tracking-wide ${heroTypeStyle.chipOnTeal}`}>{heroTypeLabel}</span>}
                  <p className="text-sm font-semibold text-teal-100/90">{next.phase === "current" ? "Now" : getDayLabel(next.dayOffset, now)} · <CompactRange startTime={next.lecture.startTime} endTime={next.lecture.endTime} /></p>
                </div>
                <div className="mt-3.5 grid gap-2 border-t border-white/15 pt-3.5 sm:grid-cols-2">
                  {next.lecture.venue && <p className="inline-flex min-w-0 items-center gap-2 text-sm font-semibold"><MapPin className="h-4 w-4 shrink-0 text-teal-200" aria-hidden="true" /><span className="truncate">{next.lecture.venue}</span></p>}
                  {next.lecture.teacher && <p className="inline-flex min-w-0 items-center gap-2 text-sm font-semibold text-teal-100"><UserRound className="h-4 w-4 shrink-0 text-teal-200" aria-hidden="true" /><span className="truncate">{next.lecture.teacher}</span></p>}
                </div>
              </section>
            ) : (
              <section className="nl-enter mb-4 rounded-[1.5rem] border border-dashed border-teal-300/70 bg-teal-50/40 px-6 py-10 text-center dark:border-teal-900 dark:bg-teal-950/20 sm:rounded-[1.75rem]">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                  <Sun className="h-6 w-6" aria-hidden="true" />
                </span>
                <h2 className="mt-4 font-display text-2xl font-semibold tracking-[-0.04em]">A clear day ahead</h2>
                <p className="mx-auto mt-1.5 max-w-sm text-sm leading-6 text-muted-foreground">No upcoming lecture is scheduled. Your timetable will be ready when the next class comes around.</p>
              </section>
            )}

            {/* Quote of the day — quiet strip under the hero, same ZenQuotes feed as the Android app. */}
            <DailyQuoteStrip className="mb-4" />

            {/* Schedule: today / tomorrow / full week, color-coded by lecture type. */}
            <section className="mb-4 rounded-3xl border border-border bg-card p-4 shadow-sm sm:p-6 lg:p-7">
              <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/45 dark:text-teal-300">
                    <CalendarDays className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-display text-lg font-semibold tracking-[-0.035em]">
                      {examModeActive
                        ? scheduleView === "today"
                          ? "Today’s exams"
                          : scheduleView === "tomorrow"
                            ? "Tomorrow’s exams"
                            : "This week’s exams"
                        : scheduleView === "today"
                          ? "Today’s timetable"
                          : scheduleView === "tomorrow"
                            ? "Tomorrow’s timetable"
                            : "This week’s timetable"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {scheduleView === "today"
                        ? new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric" }).format(now)
                        : scheduleView === "tomorrow"
                          ? new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric" }).format(tomorrow)
                          : "Monday to Friday"}
                    </p>
                  </div>
                </div>
                <div className="nl-segment" role="tablist" aria-label="Schedule view">
                  <button type="button" role="tab" aria-selected={scheduleView === "today"} data-active={scheduleView === "today"} onClick={() => setScheduleView("today")} className="nl-segment-button">Today</button>
                  <button type="button" role="tab" aria-selected={scheduleView === "tomorrow"} data-active={scheduleView === "tomorrow"} onClick={() => setScheduleView("tomorrow")} className="nl-segment-button">Tomorrow</button>
                  <button type="button" role="tab" aria-selected={scheduleView === "week"} data-active={scheduleView === "week"} onClick={() => setScheduleView("week")} className="nl-segment-button">Full week</button>
                </div>
              </div>

              {scheduleView !== "week" && (
                <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-border pt-3.5">
                  <TypeLegend lectures={scheduleView === "today" ? todayLectures : tomorrowLectures} />
                  {hasLectureItems && (
                    <p className="shrink-0 text-xs font-bold text-muted-foreground">
                      {(scheduleView === "today" ? todayLectures : tomorrowLectures).length} {(scheduleView === "today" ? todayLectures : tomorrowLectures).length === 1 ? "class" : "classes"}
                    </p>
                  )}
                </div>
              )}

              {examModeActive && !examState?.needsGroupPick ? (
                <div className="mt-5 space-y-2.5">
                  {examModeActive && (
                    <p className="rounded-xl bg-violet-50 px-3 py-2 text-xs font-medium text-violet-800 dark:bg-violet-950/40 dark:text-violet-200">
                      Exams are ongoing — the lecture timetable is paused while this date sheet is active.
                    </p>
                  )}
                  {examsForView.length === 0 ? (
                    <div className="rounded-2xl bg-muted/55 px-5 py-9 text-center">
                      <Clock3 className="mx-auto h-5 w-5 text-muted-foreground" aria-hidden="true" />
                      <p className="mt-3 font-semibold">No exams {scheduleView === "today" ? "today" : scheduleView === "tomorrow" ? "tomorrow" : "this week"}</p>
                      <p className="mt-1 text-sm text-muted-foreground">Check the full sheet on Home or another day tab.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-2">
                      {examsForView.map((exam, i) => {
                        const examNowMinutes = now.getHours() * 60 + now.getMinutes();
                        const examStatus: "done" | "now" | "upcoming" =
                          exam.date !== localIsoDate(now)
                            ? "upcoming"
                            : exam.endMinutes <= examNowMinutes
                              ? "done"
                              : exam.startMinutes <= examNowMinutes
                                ? "now"
                                : "upcoming";
                        return (
                        <article
                          key={`${exam.date}-${exam.subject}-${exam.startMinutes}-${i}`}
                          className="rounded-2xl border border-violet-200/80 bg-violet-50/40 px-4 py-3.5 dark:border-violet-900 dark:bg-violet-950/30"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-semibold text-foreground">{exam.subject}</p>
                              <p className="mt-1 text-sm text-muted-foreground">
                                {formatExamDate(exam.date, now)} · {formatExamTimeRange(exam.startMinutes, exam.endMinutes)}
                              </p>
                              {exam.sections.length > 0 && (
                                <p className="mt-1 text-xs text-muted-foreground">Sections: {exam.sections.join(", ")}</p>
                              )}
                            </div>
                            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[0.66rem] font-bold tracking-wide ${examStatus === "now" ? "bg-violet-700 text-white" : examStatus === "done" ? "bg-muted text-muted-foreground" : "bg-violet-700/10 text-violet-800 dark:text-violet-200"}`}>
                              {examStatus === "done" ? "Done" : examStatus === "now" ? "Now" : "Upcoming"}
                            </span>
                          </div>
                        </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : scheduleView !== "week" ? (
                <div className="mt-5 space-y-2.5">
                  {activeTimeline.length === 0 ? (
                    <div className="rounded-2xl bg-muted/55 px-5 py-9 text-center">
                      <Clock3 className="mx-auto h-5 w-5 text-muted-foreground" aria-hidden="true" />
                      <p className="mt-3 font-semibold">No timetable slots {scheduleView === "today" ? "today" : "tomorrow"}</p>
                      <p className="mt-1 text-sm text-muted-foreground">Enjoy the breathing room.</p>
                    </div>
                  ) : !hasLectureItems ? (
                    <FreeDayCard whenLabel={scheduleView === "today" ? "today" : "tomorrow"} />
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-2">
                      {earlyFriendParts.length > 0 ? (
                        <FriendRichText
                          parts={earlyFriendParts}
                          className="px-1 text-center text-xs leading-5 text-muted-foreground"
                        />
                      ) : null}
                      {collapsedItems.map(item => item.kind === "lecture" ? (
                        <ScheduleCard
                          key={`${item.lecture.day}-${item.lecture.startTime}-${item.lecture.subject}`}
                          lecture={item.lecture}
                          now={now}
                          friendLines={friendLinesForWindow(item.lecture.startTime, item.lecture.endTime)}
                        />
                      ) : (
                        <FreeBlock
                          key={`free-${item.start}`}
                          start={item.start}
                          end={item.end}
                          alsoFree={item.end ? alsoFreeForWindow(item.start, item.end) : null}
                          friendLines={
                            item.end
                              ? friendLinesForWindow(item.start, item.end).filter(line => {
                                  // Avoid duplicating the full-window names already shown as "Also free ·"
                                  const text = line.map(p => p.text).join("");
                                  return !text.includes("free at this time slot");
                                })
                              : []
                          }
                        />
                      ))}
                      {lateFriendParts.length > 0 ? (
                        <FriendRichText
                          parts={lateFriendParts}
                          className="px-1 pt-1 text-center text-xs leading-5 text-muted-foreground"
                        />
                      ) : null}
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-4 grid items-start gap-3 lg:grid-cols-2 xl:grid-cols-3">
                  {(() => {
                    const weekLectures = DAY_ORDER.flatMap(day => getLecturesForDay(displayTimetable, day));
                    const weekCount = weekLectures.length;
                    return (
                      <>
                        <div className="flex items-center gap-3 rounded-2xl border border-border bg-muted/35 px-4 py-3 lg:col-span-2 xl:col-span-3">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal-100 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300">
                            <CalendarDays className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[0.65rem] font-bold tracking-[0.14em] text-teal-700 dark:text-teal-300">FULL WEEK</p>
                            <p className="font-display text-lg font-semibold tracking-[-0.03em]">{weekCount} lecture{weekCount === 1 ? "" : "s"}</p>
                            <p className="text-xs text-muted-foreground">Monday to Friday</p>
                          </div>
                        </div>
                        <div className="px-1 lg:col-span-2 xl:col-span-3">
                          <TypeLegend lectures={weekLectures} />
                        </div>
                      </>
                    );
                  })()}
                  {DAY_ORDER.map(day => {
                    const lectures = getLecturesForDay(displayTimetable, day);
                    // Date label for this weekday in the current week (Mon-based).
                    const jsDay = DAY_ORDER.indexOf(day) + 1; // Mon=1
                    const cursor = new Date(now);
                    const currentJs = cursor.getDay() || 7; // Sun=7
                    const monday = new Date(cursor);
                    monday.setDate(cursor.getDate() - (currentJs - 1));
                    const dayDate = new Date(monday);
                    dayDate.setDate(monday.getDate() + (jsDay - 1));
                    const dateLabel = dayDate.toLocaleDateString(undefined, { day: "numeric", month: "long" });
                    return (
                      <section key={day} id={`week-day-${day}`} className="scroll-mt-24 rounded-2xl border border-border bg-card/80 p-4 shadow-sm">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="font-display text-[1.05rem] font-semibold tracking-[-0.03em]">{day}</h3>
                            <p className="text-xs text-muted-foreground">{dateLabel}</p>
                          </div>
                          <span className="text-xs font-bold text-teal-700 dark:text-teal-300">{lectures.length} lecture{lectures.length === 1 ? "" : "s"}</span>
                        </div>
                        {lectures.length ? (
                          <div className="mt-3 border-t border-border/80 pt-1">
                            {lectures.map(lecture => (
                              <WeekLectureRow key={`${day}-${lecture.startTime}-${lecture.subject}`} lecture={lecture} />
                            ))}
                          </div>
                        ) : (
                          <p className="mt-3 text-sm text-muted-foreground">No classes scheduled</p>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </section>


            {/* Faculty: mentor and class coordinator from the official record. */}
            {studentProfile && profileMatchesSelectedBranch && !showProfileSetup && (
              <FacultyCard profile={studentProfile} className="mb-4" />
            )}

            {/* Student profile strip — collapsed by default to keep the page calm. */}
            {studentProfile && profileMatchesSelectedBranch && !showProfileSetup && (
              <section className="mb-4 overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                <button type="button" aria-expanded={isProfileExpanded} aria-controls="full-student-profile" onClick={() => setIsProfileExpanded(current => !current)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-muted/40">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/45 dark:text-teal-300"><UserRound className="h-4 w-4" aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-semibold text-foreground">{studentProfile.studentName}</span>
                      {isClassRepresentative(studentProfile) && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-amber-500 to-rose-500 px-2 py-0.5 text-[0.62rem] font-bold tracking-[0.06em] text-white shadow-sm shadow-amber-900/20">
                          <Award className="h-3 w-3" aria-hidden="true" />
                          CR
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-muted-foreground">CRN {studentProfile.crn}{studentProfile.subsection ? ` · ${studentProfile.subsection}` : studentProfile.section ? ` · ${studentProfile.section}` : ""}</span>
                  </span>
                  <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 ease-out ${isProfileExpanded ? "rotate-180" : ""}`} aria-hidden="true" />
                </button>
                <Expandable open={isProfileExpanded} id="full-student-profile">
                  <div className="border-t border-border px-4 pb-4 pt-3">
                    <div className="flex flex-wrap gap-2">
                      <Link href="/attendance" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3.5 text-sm font-bold text-teal-800 transition hover:bg-teal-100 dark:border-teal-900 dark:bg-teal-950/35 dark:text-teal-200"><ClipboardCheck className="h-4 w-4" aria-hidden="true" />View attendance</Link>
                      <button type="button" onClick={() => setShowProfileSetup(true)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-background px-3.5 text-sm font-bold text-teal-700 transition hover:border-teal-700/30 dark:text-teal-300"><PencilLine className="h-4 w-4" aria-hidden="true" />Update profile</button>
                    </div>
                    <dl className="mt-4 grid gap-x-5 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                      {getStudentProfileDetailFields(studentProfile).map(({ label, value }) => (
                        <div key={label} className="min-w-0">
                          <dt className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">{label}</dt>
                          <dd className="mt-1 break-words font-medium">{value || "Not provided"}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </Expandable>
              </section>
            )}
          </>
        )}

        {groupsQuery.isLoading && !localTimetable && (
          <div className="mx-auto max-w-xl rounded-3xl border border-border bg-card p-9 text-center">
            <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-teal-700" aria-hidden="true" />
            <p className="mt-4 font-medium">Loading the official timetable groups…</p>
            <p className="mt-1 text-sm text-muted-foreground">This only takes a moment.</p>
          </div>
        )}

        {groupsQuery.isError && !localTimetable && (
          <div className="mx-auto max-w-xl rounded-3xl border border-amber-200 bg-amber-50 p-7 dark:border-amber-900/60 dark:bg-amber-950/25">
            <AlertCircle className="h-6 w-6 text-amber-700 dark:text-amber-300" aria-hidden="true" />
            <h1 className="mt-4 font-display text-2xl font-semibold tracking-[-0.045em]">The official timetable is unavailable.</h1>
            <p className="mt-2 leading-7 text-muted-foreground">We couldn’t load a valid timetable yet. Please check your connection and try again.</p>
            <button type="button" onClick={() => groupsQuery.refetch()} className="mt-5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 active:scale-[0.97]">Try again</button>
          </div>
        )}

        {!groupsQuery.isLoading && !groupsQuery.isError && !selectedGroup && (
          <GroupPicker
            groups={groups}
            selectedGroup={selectedGroup}
            selectedYear={pickerYear}
            selectedBranch={pickerBranch}
            onSelect={chooseGroup}
            onYearChange={setPickerYear}
            onBranchChange={setPickerBranch}
          />
        )}

        {selectedGroup && showPicker && (
          <div
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/45 px-4 py-8 backdrop-blur-[2px] sm:items-center sm:py-10"
            role="dialog"
            aria-modal="true"
            aria-label="Change timetable group"
            onClick={() => setShowPicker(false)}
          >
            <div className="nl-enter w-full max-w-xl" onClick={event => event.stopPropagation()}>
              <GroupPicker
                groups={groups}
                selectedGroup={selectedGroup}
                selectedYear={pickerYear}
                selectedBranch={pickerBranch}
                onSelect={chooseGroup}
                onYearChange={setPickerYear}
                onBranchChange={setPickerBranch}
                onClose={() => setShowPicker(false)}
                eyebrow="CHANGE GROUP"
                title="Choose your timetable group"
              />
            </div>
          </div>
        )}

        <p className="mt-10 text-center text-xs text-muted-foreground">
          <a href="https://lsgz.vercel.app" target="_blank" rel="noreferrer" className="font-semibold text-teal-700 underline decoration-teal-400 underline-offset-2 transition hover:text-teal-950 dark:text-teal-300 dark:hover:text-white">Built and maintained by LSGZ</a>
        </p>
      </main>

      <AppBottomNav />
    </div>
  );
}
