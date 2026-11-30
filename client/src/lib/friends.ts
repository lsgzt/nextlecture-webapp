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

/** Free slivers shorter than this are not worth reporting. */
export const MIN_USEFUL_FREE_MINUTES = 10;

export function isUsableFriend(friend: Friend): boolean {
  return friend.name.trim().length > 0 && friend.group.trim().length > 0;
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

/**
 * Sentences under a student's class or free block.
 * Whole-slot free friends: "Aarav is free at this time slot".
 * Partial: "Aarav is free at 12:30 PM - 1:30 PM".
 */
export function friendAvailabilitySentences(
  windows: FriendFreeWindow[],
  startMinutes: number,
  endMinutes: number,
  timeLabel: (minutes: number) => string
): string[] {
  const fullNames = windows
    .filter(w => w.startMinutes <= startMinutes && w.endMinutes >= endMinutes)
    .map(w => w.name)
    .filter((name, index, all) => all.indexOf(name) === index);
  const sentences: string[] = [];
  if (fullNames.length > 0) {
    sentences.push(`${friendNameList(fullNames)} ${friendVerb(fullNames)} free at this time slot`);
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
      sentences.push(
        `${friendNameList(names)} ${friendVerb(names)} free at ${timeLabel(start)} - ${timeLabel(end)}`
      );
    });
  return sentences;
}

export function minutesToDisplayTime(totalMinutes: number): string {
  const hours24 = Math.floor(totalMinutes / 60) % 24;
  const minutes = totalMinutes % 60;
  const meridiem = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minutes).padStart(2, "0")} ${meridiem}`;
}
