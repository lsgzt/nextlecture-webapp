/**
 * Friends-aware free periods — port of Android `domain/Friends.kt`.
 * Purely on-device: friends never leave this browser.
 */

export type Friend = {
  name: string;
  /** Exact timetable group code, e.g. "ITB2". */
  group: string;
};

export type FriendBusySlot = {
  startMinutes: number;
  endMinutes: number;
  /** Raw lecture type from timetable (L / P / T / PRACTICAL / …). */
  lectureType?: string | null;
};

export type FriendDay = {
  friend: Friend;
  lectures: FriendBusySlot[];
  hasData: boolean;
};

export type FriendFreeWindow = {
  name: string;
  startMinutes: number;
  endMinutes: number;
};

export type FriendEarlySlot = {
  name: string;
  /** Canonical type label: lecture / tutorial / lab. */
  typeLabel: string;
  startMinutes: number;
};

export type FriendLateSlot = {
  name: string;
  typeLabel: string;
  endMinutes: number;
};

/** Styled fragment for friend notes (names/types rendered bold in UI). */
export type FriendTextPart = {
  text: string;
  bold?: boolean;
};

/** Free slivers shorter than this are not worth reporting. */
export const MIN_USEFUL_FREE_MINUTES = 10;

export function isUsableFriend(friend: Friend): boolean {
  return friend.name.trim().length > 0 && friend.group.trim().length > 0;
}

export function lectureTypeLabel(raw?: string | null): "lecture" | "tutorial" | "lab" {
  const value = (raw ?? "").trim().toUpperCase();
  if (value === "T" || value === "TUTORIAL") return "tutorial";
  if (value === "P" || value === "PRACTICAL" || value === "LAB") return "lab";
  return "lecture";
}

export function isFreeDuring(day: FriendDay, startMinutes: number, endMinutes: number): boolean {
  return day.lectures.every(slot => !(slot.startMinutes < endMinutes && slot.endMinutes > startMinutes));
}

export function freeFriendNames(days: FriendDay[], startMinutes: number, endMinutes: number): string[] {
  return days
    .filter(day => day.hasData && isFreeDuring(day, startMinutes, endMinutes))
    .map(day => day.friend.name);
}

/**
 * Every friend's actual free time inside the window, as maximal free stretches.
 * Skips friends without timetable data (empty is not "free all day").
 */
export function friendsFreeWithin(days: FriendDay[], startMinutes: number, endMinutes: number): FriendFreeWindow[] {
  if (endMinutes <= startMinutes) return [];
  const windows: FriendFreeWindow[] = [];
  for (const day of days) {
    if (!day.hasData) continue;
    let cursor = startMinutes;
    const sorted = [...day.lectures].sort((a, b) => a.startMinutes - b.startMinutes);
    for (const lecture of sorted) {
      if (cursor >= endMinutes) break;
      const busyStart = Math.max(lecture.startMinutes, startMinutes);
      const busyEnd = Math.min(lecture.endMinutes, endMinutes);
      if (busyEnd <= busyStart) continue;
      if (busyStart - cursor >= MIN_USEFUL_FREE_MINUTES) {
        windows.push({ name: day.friend.name, startMinutes: cursor, endMinutes: busyStart });
      }
      cursor = Math.max(cursor, busyEnd);
    }
    if (endMinutes - cursor >= MIN_USEFUL_FREE_MINUTES) {
      windows.push({ name: day.friend.name, startMinutes: cursor, endMinutes });
    }
  }
  return windows;
}

export function friendNameList(names: string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function friendVerb(names: string[]): string {
  return names.length === 1 ? "is" : "are";
}

function pushNames(parts: FriendTextPart[], names: string[]) {
  names.forEach((name, index) => {
    if (index > 0) {
      parts.push({ text: index === names.length - 1 ? " and " : ", " });
    }
    parts.push({ text: name, bold: true });
  });
}

/**
 * Rich lines under a student's class (no "Friends ·" prefix).
 * Whole-slot: "Aarav is free at this time slot"
 * Partial: "Aarav is free at 12:30 PM - 1:30 PM"
 */
export function friendAvailabilityLines(
  windows: FriendFreeWindow[],
  startMinutes: number,
  endMinutes: number,
  timeLabel: (minutes: number) => string
): FriendTextPart[][] {
  const fullNames = windows
    .filter(w => w.startMinutes <= startMinutes && w.endMinutes >= endMinutes)
    .map(w => w.name)
    .filter((name, index, all) => all.indexOf(name) === index);
  const lines: FriendTextPart[][] = [];
  if (fullNames.length > 0) {
    const parts: FriendTextPart[] = [];
    pushNames(parts, fullNames);
    parts.push({ text: ` ${friendVerb(fullNames)} free at this time slot` });
    lines.push(parts);
  }
  const partial = windows.filter(w => !fullNames.includes(w.name));
  const grouped = new Map<string, FriendFreeWindow[]>();
  for (const window of partial) {
    const key = `${window.startMinutes}|${window.endMinutes}`;
    const list = grouped.get(key) ?? [];
    list.push(window);
    grouped.set(key, list);
  }
  [...grouped.entries()]
    .sort((a, b) => Number(a[0].split("|")[0]) - Number(b[0].split("|")[0]))
    .forEach(([, same]) => {
      const names = same.map(w => w.name).filter((name, index, all) => all.indexOf(name) === index);
      const start = same[0].startMinutes;
      const end = same[0].endMinutes;
      const parts: FriendTextPart[] = [];
      pushNames(parts, names);
      parts.push({ text: ` ${friendVerb(names)} free at ${timeLabel(start)} - ${timeLabel(end)}` });
      lines.push(parts);
    });
  return lines;
}

/** Free-period line: "Also free · Vikram, Vishal, Prince" (full-window only names). */
export function alsoFreeLine(
  windows: FriendFreeWindow[],
  startMinutes: number,
  endMinutes: number
): FriendTextPart[] | null {
  const fullNames = windows
    .filter(w => w.startMinutes <= startMinutes && w.endMinutes >= endMinutes)
    .map(w => w.name)
    .filter((name, index, all) => all.indexOf(name) === index);
  if (fullNames.length === 0) return null;
  const parts: FriendTextPart[] = [{ text: "Also free · " }];
  pushNames(parts, fullNames);
  return parts;
}

/**
 * For each friend with data, earliest lecture starting strictly before the student's first class.
 */
export function earlySlotsBefore(days: FriendDay[], beforeMinutes: number): FriendEarlySlot[] {
  return days
    .filter(day => day.hasData)
    .map(day => {
      const first = day.lectures
        .filter(slot => slot.startMinutes < beforeMinutes)
        .sort((a, b) => a.startMinutes - b.startMinutes)[0];
      if (!first) return null;
      return {
        name: day.friend.name,
        typeLabel: lectureTypeLabel(first.lectureType),
        startMinutes: first.startMinutes,
      } satisfies FriendEarlySlot;
    })
    .filter((slot): slot is FriendEarlySlot => Boolean(slot))
    .sort((a, b) => a.startMinutes - b.startMinutes || a.name.localeCompare(b.name));
}

/**
 * For each friend with data, latest-ending lecture ending strictly after the student's last class.
 */
export function lateSlotsAfter(days: FriendDay[], afterMinutes: number): FriendLateSlot[] {
  return days
    .filter(day => day.hasData)
    .map(day => {
      const last = day.lectures
        .filter(slot => slot.endMinutes > afterMinutes)
        .sort((a, b) => b.endMinutes - a.endMinutes)[0];
      if (!last) return null;
      return {
        name: day.friend.name,
        typeLabel: lectureTypeLabel(last.lectureType),
        endMinutes: last.endMinutes,
      } satisfies FriendLateSlot;
    })
    .filter((slot): slot is FriendLateSlot => Boolean(slot))
    .sort((a, b) => a.endMinutes - b.endMinutes || a.name.localeCompare(b.name));
}

/** "Vishal has a lecture at 8:30 AM" / mixed-type groups. */
export function friendsBeforeDayParts(
  slots: FriendEarlySlot[],
  timeLabel: (minutes: number) => string
): FriendTextPart[] {
  if (slots.length === 0) return [];
  const byTime = new Map<number, FriendEarlySlot[]>();
  for (const slot of slots) {
    const list = byTime.get(slot.startMinutes) ?? [];
    list.push(slot);
    byTime.set(slot.startMinutes, list);
  }
  const parts: FriendTextPart[] = [];
  [...byTime.entries()]
    .sort((a, b) => a[0] - b[0])
    .forEach(([startMinutes, group], timeIndex) => {
      if (timeIndex > 0) parts.push({ text: " · " });
      const types = [...new Set(group.map(item => item.typeLabel))];
      if (types.length === 1) {
        pushNames(parts, group.map(item => item.name));
        parts.push({ text: group.length === 1 ? " has a " : " have a " });
        parts.push({ text: types[0], bold: true });
        parts.push({ text: ` at ${timeLabel(startMinutes)}` });
      } else {
        group.forEach((slot, index) => {
          if (index > 0) parts.push({ text: " and " });
          parts.push({ text: slot.name, bold: true });
          parts.push({ text: " has a " });
          parts.push({ text: slot.typeLabel, bold: true });
        });
        parts.push({ text: ` at ${timeLabel(startMinutes)}` });
      }
    });
  return parts;
}

/** "Prince has a lab and Vikram has a tutorial until 4:30 PM". */
export function friendsAfterDayParts(
  slots: FriendLateSlot[],
  timeLabel: (minutes: number) => string
): FriendTextPart[] {
  if (slots.length === 0) return [];
  const byEnd = new Map<number, FriendLateSlot[]>();
  for (const slot of slots) {
    const list = byEnd.get(slot.endMinutes) ?? [];
    list.push(slot);
    byEnd.set(slot.endMinutes, list);
  }
  const parts: FriendTextPart[] = [];
  [...byEnd.entries()]
    .sort((a, b) => a[0] - b[0])
    .forEach(([endMinutes, group], timeIndex) => {
      if (timeIndex > 0) parts.push({ text: " · " });
      const types = [...new Set(group.map(item => item.typeLabel))];
      if (types.length === 1) {
        pushNames(parts, group.map(item => item.name));
        parts.push({ text: group.length === 1 ? " has a " : " have a " });
        parts.push({ text: types[0], bold: true });
        parts.push({ text: ` until ${timeLabel(endMinutes)}` });
      } else {
        group.forEach((slot, index) => {
          if (index > 0) parts.push({ text: " and " });
          parts.push({ text: slot.name, bold: true });
          parts.push({ text: " has a " });
          parts.push({ text: slot.typeLabel, bold: true });
        });
        parts.push({ text: ` until ${timeLabel(endMinutes)}` });
      }
    });
  return parts;
}

export function minutesToDisplayTime(totalMinutes: number): string {
  const hours24 = Math.floor(totalMinutes / 60) % 24;
  const minutes = totalMinutes % 60;
  const meridiem = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minutes).padStart(2, "0")} ${meridiem}`;
}
