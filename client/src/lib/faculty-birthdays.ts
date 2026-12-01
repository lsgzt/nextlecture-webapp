/**
 * Faculty birthday projection — port of Android FacultyBirthdays.kt.
 */
import { FACULTY_DIRECTORY, type FacultyMember } from "@/data/faculty-directory";

export type FacultyBirthday = {
  member: FacultyMember;
  /** ISO YYYY-MM-DD of birth (year as published). */
  birthDate: string;
  /** Next occurrence (ISO date, year may be this or next). */
  nextDate: string;
  /** 0 = today. */
  daysUntil: number;
  turningAge: number;
};

function parseIsoDate(value: string | undefined): { y: number; m: number; d: number } | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
}

function toIso(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function nextOccurrence(birth: { y: number; m: number; d: number }, today: Date): { next: Date; turningAge: number } {
  const year = today.getFullYear();
  let next = new Date(year, birth.m - 1, birth.d);
  // Normalize local midnight comparison
  const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (next < todayMid) {
    next = new Date(year + 1, birth.m - 1, birth.d);
  }
  const turningAge = next.getFullYear() - birth.y;
  return { next, turningAge };
}

function daysBetween(from: Date, to: Date): number {
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

/** Upcoming birthdays, soonest first, capped at [limit]. */
export function upcomingFacultyBirthdays(today: Date = new Date(), limit = 40): FacultyBirthday[] {
  const seen = new Set<string>();
  const rows: FacultyBirthday[] = [];

  for (const member of FACULTY_DIRECTORY) {
    const birth = parseIsoDate(member.date_of_birth);
    if (!birth) continue;
    const key = `${member.name.trim().toUpperCase()}|${member.date_of_birth}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const { next, turningAge } = nextOccurrence(birth, today);
    rows.push({
      member,
      birthDate: member.date_of_birth!,
      nextDate: toIso(next.getFullYear(), next.getMonth() + 1, next.getDate()),
      daysUntil: daysBetween(today, next),
      turningAge,
    });
  }

  rows.sort((a, b) => a.daysUntil - b.daysUntil || a.member.name.localeCompare(b.member.name));
  return rows.slice(0, limit);
}

export function formatBirthdayLabel(item: FacultyBirthday): string {
  if (item.daysUntil === 0) return "Today";
  if (item.daysUntil === 1) return "Tomorrow";
  return `In ${item.daysUntil} days`;
}

export function formatNextDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}


const BIRTHDAY_WISHES = [
  "Wishing you a day as wonderful as your lectures!",
  "May this year bring you success, health and happiness!",
  "Have an amazing day — you deserve it!",
  "May the year ahead be your best one yet!",
  "Sending warm wishes on your special day!",
  "May your day be filled with joy and celebration!",
  "Here's to another great year of inspiring students!",
  "Wishing you good health and happiness always!",
  "May all your wishes come true today!",
  "Have a fantastic birthday and a brilliant year ahead!",
];

/** Deterministic daily wish line for a teacher (Android parity). */
export function birthdayWishFor(name: string, today: Date = new Date()): string {
  const day = Math.floor(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86400000);
  let hash = 0;
  const key = `${name.trim().toUpperCase()}|${day}`;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
  const index = Math.abs(hash) % BIRTHDAY_WISHES.length;
  return BIRTHDAY_WISHES[index];
}

/** Compact month-day label e.g. "2 Dec". */
export function formatShortDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
