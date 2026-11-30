import type { Lecture } from "@shared/timetable";
import type { StudentProfile } from "@shared/student-profile";
import { ATTENDANCE_LEADERBOARD_SCOPES, type AttendanceHistory, type AttendanceLeaderboard, type AttendanceLeaderboardEntry, type AttendanceLeaderboardScope, type AttendanceLectureType, type AttendanceRecord, type AttendanceRecordInput, type AttendanceSession, type AttendanceStatus, type AttendanceSummary } from "@shared/attendance";

export const ATTENDANCE_INSTALLATION_KEY = "nextlecture:attendance:installation:v1";
export const ATTENDANCE_SESSION_KEY = "nextlecture:attendance:session:v1";
export const ATTENDANCE_PROFILE_SCOPE_KEY = "nextlecture:attendance:profile-scope:v1";
export const ATTENDANCE_TARGET_KEY = "nextlecture:attendance:target:v1";
export const DEFAULT_LEADERBOARD_SCOPE: AttendanceLeaderboardScope = "subsection";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem"> & Partial<Pick<Storage, "key" | "length">>;
type FetchLike = typeof fetch;

type StoredAttendanceSession = AttendanceSession & { profileFingerprint: string };

export class AttendanceApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "AttendanceApiError";
  }
}

function normalize(value: string | null | undefined) {
  return value?.trim() ?? "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function nonNegativeInteger(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

function leaderboardPercentage(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value * 10) / 10)) : 0;
}

export function isAttendanceLeaderboardScope(value: unknown): value is AttendanceLeaderboardScope {
  return typeof value === "string" && (ATTENDANCE_LEADERBOARD_SCOPES as readonly string[]).includes(value);
}

export function shouldApplyLeaderboardResponse(requestId: number, activeRequestId: number, requestProfileScope: string, activeProfileScope: string) {
  return requestId === activeRequestId && requestProfileScope === activeProfileScope;
}

function sanitizeLeaderboardEntry(value: unknown): AttendanceLeaderboardEntry | null {
  if (!isRecord(value)) return null;
  const name = typeof value.name === "string" ? value.name.trim() : "";
  if (!name) return null;
  return {
    rank: Math.max(1, nonNegativeInteger(value.rank)),
    name,
    percentage: leaderboardPercentage(value.percentage),
    markedTotal: nonNegativeInteger(value.markedTotal),
    currentStreak: nonNegativeInteger(value.currentStreak),
  };
}

/** Removes unknown and non-display-safe API fields before leaderboard data reaches React state. */
export function normalizeAttendanceLeaderboard(value: unknown, fallbackScope: AttendanceLeaderboardScope = DEFAULT_LEADERBOARD_SCOPE): AttendanceLeaderboard {
  const payload = isRecord(value) ? value : {};
  const rows = Array.isArray(payload.rows) ? payload.rows.map(sanitizeLeaderboardEntry).filter((row): row is AttendanceLeaderboardEntry => Boolean(row && row.markedTotal > 0)) : [];
  const me = sanitizeLeaderboardEntry(payload.me);
  return {
    scope: isAttendanceLeaderboardScope(payload.scope) ? payload.scope : fallbackScope,
    scopeLabel: typeof payload.scopeLabel === "string" && payload.scopeLabel.trim() ? payload.scopeLabel.trim() : `${fallbackScope[0].toUpperCase()}${fallbackScope.slice(1)} leaderboard`,
    participants: Math.max(rows.length, nonNegativeInteger(payload.participants)),
    rows,
    me: me && me.markedTotal > 0 ? me : null,
  };
}

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function sha256LowercaseHex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return bytesToHex(new Uint8Array(digest));
}

/** Matches Android exactly: registration number, CRN, branch, saved subsection, then student name. */
export async function createProfileFingerprint(profile: StudentProfile) {
  return sha256LowercaseHex([normalize(profile.registrationNumber), normalize(profile.crn), normalize(profile.branch), normalize(profile.subsection), normalize(profile.studentName)].join("|"));
}

/** CRN-led local scope used to isolate browser state when the saved student changes. */
export function getAttendanceProfileScope(profile: StudentProfile) {
  return [normalize(profile.crn), normalize(profile.branch), normalize(profile.subsection), normalize(profile.studentName)].join("|");
}

export function getInstallationId(storage: StorageLike) {
  const existing = storage.getItem(ATTENDANCE_INSTALLATION_KEY);
  if (existing && existing.length >= 16) return existing;
  const created = crypto.randomUUID();
  storage.setItem(ATTENDANCE_INSTALLATION_KEY, created);
  return created;
}


const ATTENDANCE_HISTORY_CACHE_PREFIX = "nextlecture:attendance-history:";
const ATTENDANCE_HISTORY_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const ATTENDANCE_LEADERBOARD_CACHE_PREFIX = "nextlecture:attendance-leaderboard:";
const ATTENDANCE_LEADERBOARD_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

type HistoryCacheEnvelope = {
  fetchedAt: number;
  from: string;
  to: string;
  scope: string;
  history: AttendanceHistory;
};

type LeaderboardCacheEnvelope = {
  fetchedAt: number;
  scope: string;
  leaderboardScope: string;
  leaderboard: AttendanceLeaderboard;
};

export function minutesToAttendanceTime(totalMinutes: number) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function readCachedAttendanceHistory(storage: StorageLike, profileScope: string, from: string, to: string): AttendanceHistory | null {
  try {
    const raw = storage.getItem(`${ATTENDANCE_HISTORY_CACHE_PREFIX}${profileScope}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HistoryCacheEnvelope;
    if (!parsed?.history || parsed.from !== from || parsed.to !== to || parsed.scope !== profileScope) return null;
    if (Date.now() - parsed.fetchedAt > ATTENDANCE_HISTORY_CACHE_TTL_MS) return null;
    return parsed.history;
  } catch {
    return null;
  }
}

export function writeCachedAttendanceHistory(storage: StorageLike, profileScope: string, from: string, to: string, history: AttendanceHistory) {
  try {
    const envelope: HistoryCacheEnvelope = { fetchedAt: Date.now(), from, to, scope: profileScope, history };
    storage.setItem(`${ATTENDANCE_HISTORY_CACHE_PREFIX}${profileScope}`, JSON.stringify(envelope));
  } catch {
    // ignore quota errors
  }
}

export function invalidateCachedAttendanceHistory(storage: StorageLike, profileScope?: string) {
  try {
    if (profileScope) {
      storage.removeItem(`${ATTENDANCE_HISTORY_CACHE_PREFIX}${profileScope}`);
      return;
    }
    const length = storage.length ?? 0;
    if (!storage.key || !length) return;
    for (let i = length - 1; i >= 0; i -= 1) {
      const key = storage.key(i);
      if (key?.startsWith(ATTENDANCE_HISTORY_CACHE_PREFIX) || key?.startsWith(ATTENDANCE_LEADERBOARD_CACHE_PREFIX)) {
        storage.removeItem(key);
      }
    }
  } catch {
    // ignore
  }
}

export function readCachedAttendanceLeaderboard(storage: StorageLike, profileScope: string, leaderboardScope: string): AttendanceLeaderboard | null {
  try {
    const raw = storage.getItem(`${ATTENDANCE_LEADERBOARD_CACHE_PREFIX}${profileScope}:${leaderboardScope}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LeaderboardCacheEnvelope;
    if (!parsed?.leaderboard || parsed.scope !== profileScope || parsed.leaderboardScope !== leaderboardScope) return null;
    if (Date.now() - parsed.fetchedAt > ATTENDANCE_LEADERBOARD_CACHE_TTL_MS) return null;
    return parsed.leaderboard;
  } catch {
    return null;
  }
}

export function writeCachedAttendanceLeaderboard(storage: StorageLike, profileScope: string, leaderboardScope: string, leaderboard: AttendanceLeaderboard) {
  try {
    const envelope: LeaderboardCacheEnvelope = { fetchedAt: Date.now(), scope: profileScope, leaderboardScope, leaderboard };
    storage.setItem(`${ATTENDANCE_LEADERBOARD_CACHE_PREFIX}${profileScope}:${leaderboardScope}`, JSON.stringify(envelope));
  } catch {
    // ignore
  }
}

export function clampAttendanceTarget(value: number) {
  if (!Number.isFinite(value)) return 75;
  return Math.min(100, Math.max(50, Math.round(value)));
}

export function readAttendanceTarget(storage: StorageLike) {
  const raw = storage.getItem(ATTENDANCE_TARGET_KEY);
  return raw === null ? 75 : clampAttendanceTarget(Number(raw));
}

export function saveAttendanceTarget(storage: StorageLike, target: number) {
  const clamped = clampAttendanceTarget(target);
  storage.setItem(ATTENDANCE_TARGET_KEY, String(clamped));
  return clamped;
}

export function formatLocalAttendanceDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function timeToMinutes(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export async function createLectureKey(attendanceDate: string, groupName: string, lecture: Pick<Lecture, "startTime" | "endTime" | "subject" | "teacher" | "venue">) {
  return sha256LowercaseHex([
    attendanceDate,
    normalize(groupName),
    timeToMinutes(lecture.startTime),
    timeToMinutes(lecture.endTime),
    normalize(lecture.subject),
    normalize(lecture.teacher),
    normalize(lecture.venue),
  ].join("|"));
}

export function normalizeAttendanceLectureType(value: string | null | undefined): AttendanceLectureType {
  const normalized = (value ?? "").trim().toLowerCase();
  if (["p", "practical", "lab", "laboratory"].includes(normalized)) return "practical";
  if (["t", "tutorial"].includes(normalized)) return "tutorial";
  if (["l", "lecture", "theory"].includes(normalized)) return "lecture";
  return "unspecified";
}

export async function createAttendanceRecordInput(attendanceDate: string, groupName: string, lecture: Pick<Lecture, "startTime" | "endTime" | "subject" | "teacher" | "venue" | "lectureType">, status: AttendanceStatus): Promise<AttendanceRecordInput> {
  return {
    attendanceDate,
    lectureKey: await createLectureKey(attendanceDate, groupName, lecture),
    status,
    subject: normalize(lecture.subject),
    teacher: normalize(lecture.teacher),
    venue: normalize(lecture.venue),
    startMinutes: timeToMinutes(lecture.startTime),
    endMinutes: timeToMinutes(lecture.endTime),
    lectureType: normalizeAttendanceLectureType(lecture.lectureType),
  };
}

export function calculateAttendanceSummary(records: AttendanceRecord[], target: number): AttendanceSummary {
  const normalizedTarget = clampAttendanceTarget(target);
  const present = records.filter(record => record.status === "present").length;
  const absent = records.filter(record => record.status === "absent").length;
  const markedTotal = present + absent;
  const percentage = markedTotal ? Math.round((present / markedTotal) * 1000) / 10 : null;
  const targetRatio = normalizedTarget / 100;
  const affordableMisses = targetRatio === 1 ? 0 : Math.max(0, Math.floor(present / targetRatio - markedTotal));
  const lecturesToAttend = markedTotal === 0 || percentage === null || percentage >= normalizedTarget || targetRatio === 1
    ? null
    : Math.max(0, Math.ceil((targetRatio * markedTotal - present) / (1 - targetRatio)));
  return { present, absent, markedTotal, percentage, target: normalizedTarget, affordableMisses, lecturesToAttend };
}

function readStoredSession(storage: StorageLike, profileFingerprint: string) {
  try {
    const raw = storage.getItem(ATTENDANCE_SESSION_KEY);
    const parsed = raw ? JSON.parse(raw) as Partial<StoredAttendanceSession> : null;
    if (!parsed || parsed.profileFingerprint !== profileFingerprint || typeof parsed.accessToken !== "string" || typeof parsed.studentId !== "string" || typeof parsed.issuedAt !== "string") return null;
    return parsed as StoredAttendanceSession;
  } catch {
    return null;
  }
}

async function responseMessage(response: Response) {
  try {
    const body = await response.clone().json() as { message?: string; error?: string };
    return body.message || body.error || `Attendance sync failed (${response.status}).`;
  } catch {
    return `Attendance sync failed (${response.status}).`;
  }
}


export type SubjectAttendanceRow = {
  subject: string;
  present: number;
  absent: number;
  markedTotal: number;
  percentage: number | null;
  byType: Record<AttendanceLectureType, { present: number; absent: number; markedTotal: number; percentage: number | null }>;
};

/** Matches Android SubjectSummaryCard: group present/absent marks by subject, sort A–Z. */
export function buildSubjectWiseSummaries(records: AttendanceRecord[], target: number): SubjectAttendanceRow[] {
  const groups = new Map<string, AttendanceRecord[]>();
  for (const record of records) {
    if (record.status !== "present" && record.status !== "absent") continue;
    const subject = (record.subject ?? "").trim() || "Unnamed subject";
    const list = groups.get(subject) ?? [];
    list.push(record);
    groups.set(subject, list);
  }
  return Array.from(groups.entries())
    .sort((a, b) => a[0].localeCompare(b[0], undefined, { sensitivity: "base" }))
    .map(([subject, subjectRecords]) => {
      const summary = calculateAttendanceSummary(subjectRecords, target);
      const byType = Object.fromEntries(["lecture", "practical", "tutorial", "unspecified"].map(type => {
        const typeSummary = calculateAttendanceSummary(subjectRecords.filter(record => normalizeAttendanceLectureType(record.lecture_type) === type), target);
        return [type, { present: typeSummary.present, absent: typeSummary.absent, markedTotal: typeSummary.markedTotal, percentage: typeSummary.percentage }];
      })) as SubjectAttendanceRow["byType"];
      return {
        subject,
        present: summary.present,
        absent: summary.absent,
        markedTotal: summary.markedTotal,
        percentage: summary.percentage,
        byType,
      };
    });
}

export function createAttendanceClient({ storage, fetcher = fetch }: { storage: StorageLike; fetcher?: FetchLike }) {
  function ensureProfileScope(profile: StudentProfile) {
    const scope = getAttendanceProfileScope(profile);
    const previous = storage.getItem(ATTENDANCE_PROFILE_SCOPE_KEY);
    if (previous && previous !== scope) {
      storage.removeItem(ATTENDANCE_SESSION_KEY);
      storage.removeItem(ATTENDANCE_INSTALLATION_KEY);
    }
    storage.setItem(ATTENDANCE_PROFILE_SCOPE_KEY, scope);
    return scope;
  }

  async function createSession(profile: StudentProfile, profileFingerprint: string) {
    const response = await fetcher("/api/attendance/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        installationId: getInstallationId(storage),
        profileFingerprint,
        branch: normalize(profile.branch),
        subsection: normalize(profile.subsection),
        timetableGroup: normalize(profile.subsection),
        displayName: normalize(profile.studentName),
        section: normalize(profile.section),
      }),
    });
    if (!response.ok) throw new AttendanceApiError(response.status, await responseMessage(response));
    const session = await response.json() as AttendanceSession;
    if (!session.accessToken || !session.studentId || !session.issuedAt) throw new AttendanceApiError(502, "Attendance session could not be created. Please try again.");
    storage.setItem(ATTENDANCE_SESSION_KEY, JSON.stringify({ ...session, profileFingerprint } satisfies StoredAttendanceSession));
    return session;
  }

  async function withSession<T>(profile: StudentProfile, operation: (token: string) => Promise<T>) {
    ensureProfileScope(profile);
    const profileFingerprint = await createProfileFingerprint(profile);
    let session = readStoredSession(storage, profileFingerprint) ?? await createSession(profile, profileFingerprint);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        return await operation(session.accessToken);
      } catch (error) {
        if (!(error instanceof AttendanceApiError) || error.status !== 401 || attempt === 1) throw error;
        storage.removeItem(ATTENDANCE_SESSION_KEY);
        session = await createSession(profile, profileFingerprint);
      }
    }
    throw new AttendanceApiError(401, "Attendance session expired. Please try again.");
  }

  async function authenticatedRequest<T>(profile: StudentProfile, path: string, init: RequestInit) {
    return withSession(profile, async accessToken => {
      let response: Response;
      try {
        response = await fetcher(`/api/attendance${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${accessToken}` } });
      } catch {
        throw new AttendanceApiError(503, "Attendance could not be synced. Check your connection and try again.");
      }
      if (!response.ok) throw new AttendanceApiError(response.status, await responseMessage(response));
      if (response.status === 204) return undefined as T;
      const body = await response.text();
      return (body ? JSON.parse(body) : undefined) as T;
    });
  }

  return {
    async getHistory(profile: StudentProfile, from: string, to: string, target: number) {
      return authenticatedRequest<AttendanceHistory>(profile, `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&target=${clampAttendanceTarget(target)}`, { method: "GET" });
    },
    async getLeaderboard(profile: StudentProfile, scope: AttendanceLeaderboardScope = DEFAULT_LEADERBOARD_SCOPE) {
      const response = await authenticatedRequest<unknown>(profile, `/leaderboard?scope=${encodeURIComponent(scope)}`, { method: "GET" });
      return normalizeAttendanceLeaderboard(response, scope);
    },
    async saveRecord(profile: StudentProfile, record: AttendanceRecordInput) {
      const response = await authenticatedRequest<AttendanceRecord | { record?: AttendanceRecord }>(profile, "/records", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(record) });
      invalidateCachedAttendanceHistory(storage, getAttendanceProfileScope(profile));
      return response && typeof response === "object" && "record" in response && response.record ? response.record : response as AttendanceRecord;
    },
    async clearRecord(profile: StudentProfile, attendanceDate: string, lectureKey: string) {
      const result = await authenticatedRequest<{ ok?: boolean }>(profile, `/records?date=${encodeURIComponent(attendanceDate)}&lectureKey=${encodeURIComponent(lectureKey)}`, { method: "DELETE" });
      invalidateCachedAttendanceHistory(storage, getAttendanceProfileScope(profile));
      return result;
    },
    clearStoredSession() { storage.removeItem(ATTENDANCE_SESSION_KEY); },
    resetStoredIdentity() {
      storage.removeItem(ATTENDANCE_SESSION_KEY);
      storage.removeItem(ATTENDANCE_INSTALLATION_KEY);
      storage.removeItem(ATTENDANCE_PROFILE_SCOPE_KEY);
    },
  };
}
