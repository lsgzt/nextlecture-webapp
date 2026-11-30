import { LoaderCircle, Search, ArrowLeftRight, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { AttendanceLectureType, AttendanceRecordInput, AttendanceStatus } from "@shared/attendance";
import type { StudentProfile } from "@shared/student-profile";
import {
  createAttendanceClient,
  createAttendanceRecordInput,
  formatLocalAttendanceDate,
  minutesToAttendanceTime,
} from "@/lib/attendance";

const LECTURE_TYPES: Array<{ value: AttendanceLectureType; label: string }> = [
  { value: "lecture", label: "Lecture" },
  { value: "practical", label: "Practical" },
  { value: "tutorial", label: "Tutorial" },
  { value: "unspecified", label: "Other" },
];

type ManualAttendanceDialogProps = {
  open: boolean;
  onClose: () => void;
  profile: StudentProfile;
  groupName: string;
  subjects: string[];
  defaultDate: Date;
  onSaved: (record: AttendanceRecordInput, status: AttendanceStatus) => void;
};


function toTimeValue(totalMinutes: number) {
  return minutesToAttendanceTime(Math.max(0, Math.min(23 * 60 + 59, totalMinutes)));
}

function parseTimeValue(value: string) {
  const [h, m] = value.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

/**
 * Android-parity manual mark for teacher swaps and make-up classes that are
 * not on the published timetable slot for the selected day.
 */
export function ManualAttendanceDialog({
  open,
  onClose,
  profile,
  groupName,
  subjects,
  defaultDate,
  onSaved,
}: ManualAttendanceDialogProps) {
  const client = useMemo(() => createAttendanceClient({ storage: localStorage }), []);
  const [subjectQuery, setSubjectQuery] = useState("");
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lectureType, setLectureType] = useState<AttendanceLectureType>("lecture");
  const [dateValue, setDateValue] = useState(() => formatLocalAttendanceDate(defaultDate));
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState<AttendanceStatus | null>(null);

  const filteredSubjects = useMemo(() => {
    const q = subjectQuery.trim().toLowerCase();
    if (!q) return subjects;
    return subjects.filter(s => s.toLowerCase().includes(q));
  }, [subjectQuery, subjects]);

  const currentSubject = (selectedSubject ?? subjectQuery).trim();
  const hasCustomOption =
    subjectQuery.trim().length > 0 &&
    !subjects.some(s => s.toLowerCase() === subjectQuery.trim().toLowerCase());

  if (!open) return null;

  async function submit(status: AttendanceStatus) {
    const startMinutes = parseTimeValue(startTime);
    const endMinutes = parseTimeValue(endTime);
    if (!currentSubject) {
      setFormError("Pick or type a subject name first");
      return;
    }
    if (startMinutes === null || endMinutes === null) {
      setFormError("Enter a valid start and end time");
      return;
    }
    if (endMinutes <= startMinutes) {
      setFormError("End time must be after start time");
      return;
    }
    setFormError(null);
    setSaving(status);
    try {
      const lecture = {
        startTime: toTimeValue(startMinutes),
        endTime: toTimeValue(endMinutes),
        subject: currentSubject,
        teacher: "",
        venue: "",
        lectureType,
      };
      const record = await createAttendanceRecordInput(dateValue, groupName, lecture, status);
      await client.saveRecord(profile, record);
      onSaved(record, status);
      onClose();
      setSubjectQuery("");
      setSelectedSubject(null);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Could not save manual attendance");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="manual-attendance-title">
      <button type="button" className="absolute inset-0 cursor-default" aria-label="Close dialog" onClick={() => !saving && onClose()} />
      <div className="relative z-10 flex max-h-[min(92vh,760px)] w-full max-w-md flex-col overflow-hidden rounded-[1.5rem] border border-border bg-card shadow-2xl">
        <div className="flex items-center gap-3 border-b border-border px-4 py-3.5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/45 dark:text-teal-300">
            <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="manual-attendance-title" className="font-display text-lg font-semibold tracking-[-0.03em]">
              Manual attendance
            </h2>
            <p className="text-xs text-muted-foreground">For swaps and make-up lectures</p>
          </div>
          <button
            type="button"
            disabled={Boolean(saving)}
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-full bg-muted text-muted-foreground transition hover:bg-muted/80 disabled:opacity-50"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">Subject</p>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={selectedSubject ?? subjectQuery}
                onChange={event => {
                  setSelectedSubject(null);
                  setSubjectQuery(event.target.value);
                  setMenuOpen(true);
                  setFormError(null);
                }}
                onFocus={() => setMenuOpen(true)}
                placeholder="Search or type a subject"
                className="h-11 w-full rounded-xl border border-input bg-background pl-10 pr-3 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
                autoComplete="off"
              />
              {menuOpen && (filteredSubjects.length > 0 || hasCustomOption) && (
                <ul className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-border bg-card py-1 shadow-lg">
                  {filteredSubjects.map(subject => (
                    <li key={subject}>
                      <button
                        type="button"
                        className="flex w-full px-3 py-2.5 text-left text-sm transition hover:bg-teal-50 dark:hover:bg-teal-950/30"
                        onClick={() => {
                          setSelectedSubject(subject);
                          setSubjectQuery(subject);
                          setMenuOpen(false);
                        }}
                      >
                        {subject}
                      </button>
                    </li>
                  ))}
                  {hasCustomOption && (
                    <li>
                      <button
                        type="button"
                        className="flex w-full px-3 py-2.5 text-left text-sm font-medium text-teal-800 transition hover:bg-teal-50 dark:text-teal-200 dark:hover:bg-teal-950/30"
                        onClick={() => {
                          setSelectedSubject(subjectQuery.trim());
                          setMenuOpen(false);
                        }}
                      >
                        Use “{subjectQuery.trim()}”
                      </button>
                    </li>
                  )}
                </ul>
              )}
            </div>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">Lecture type</p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {LECTURE_TYPES.map(option => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setLectureType(option.value)}
                  className={`rounded-xl border px-2 py-2 text-xs font-bold transition ${
                    lectureType === option.value
                      ? "border-teal-700 bg-teal-700 text-white"
                      : "border-border bg-background text-muted-foreground hover:border-teal-300"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">Date</p>
            <input
              type="date"
              value={dateValue}
              max={formatLocalAttendanceDate(new Date())}
              onChange={event => setDateValue(event.target.value)}
              className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">Start</p>
              <input
                type="time"
                value={startTime}
                onChange={event => setStartTime(event.target.value)}
                className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
              />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">End</p>
              <input
                type="time"
                value={endTime}
                onChange={event => setEndTime(event.target.value)}
                className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
              />
            </div>
          </div>

          {formError && (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/25 dark:text-rose-100">
              {formError}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-border p-4">
          <button
            type="button"
            disabled={Boolean(saving)}
            onClick={() => void submit("present")}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-3 text-sm font-bold text-white transition hover:bg-teal-800 disabled:opacity-60"
          >
            {saving === "present" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
            Present
          </button>
          <button
            type="button"
            disabled={Boolean(saving)}
            onClick={() => void submit("absent")}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 text-sm font-bold text-rose-800 transition hover:bg-rose-100 disabled:opacity-60 dark:border-rose-900 dark:bg-rose-950/35 dark:text-rose-100"
          >
            {saving === "absent" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
            Absent
          </button>
        </div>
      </div>
    </div>
  );
}

export function ManualAttendancePromptCard({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-3 rounded-2xl border border-border bg-teal-50/70 p-4 text-left shadow-sm transition hover:border-teal-700/30 hover:shadow-md dark:bg-teal-950/25 sm:p-4"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-teal-100 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300">
        <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-foreground">Mark attendance for a different subject?</span>
        <span className="mt-0.5 block text-sm text-muted-foreground">Teacher swap or make-up class — pick subject, type, and time.</span>
      </span>
    </button>
  );
}
