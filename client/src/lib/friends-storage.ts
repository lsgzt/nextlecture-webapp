import type { Friend } from "@/lib/friends";
import { isUsableFriend } from "@/lib/friends";

const FRIENDS_KEY = "nextlecture:friends:v1";

function normalizeFriend(raw: unknown): Friend | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const name = typeof row.name === "string" ? row.name.trim() : "";
  const group = typeof row.group === "string" ? row.group.trim().toUpperCase() : "";
  if (!name || !group) return null;
  return { name, group };
}

export function readFriends(storage: Pick<Storage, "getItem"> = localStorage): Friend[] {
  try {
    const raw = storage.getItem(FRIENDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const friends = parsed.map(normalizeFriend).filter((item): item is Friend => Boolean(item));
    // Unique by case-insensitive name, keep first
    const seen = new Set<string>();
    return friends.filter(friend => {
      const key = friend.name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  } catch {
    return [];
  }
}

export function writeFriends(friends: Friend[], storage: Pick<Storage, "setItem"> = localStorage): Friend[] {
  const cleaned = friends.filter(isUsableFriend);
  storage.setItem(FRIENDS_KEY, JSON.stringify(cleaned));
  return cleaned;
}

export function addFriend(friend: Friend, storage: Storage = localStorage): { friends: Friend[]; error?: string } {
  const name = friend.name.trim();
  const group = friend.group.trim().toUpperCase();
  if (!name) return { friends: readFriends(storage), error: "Enter a name" };
  if (!group) return { friends: readFriends(storage), error: "Pick their timetable group" };
  const existing = readFriends(storage);
  if (existing.some(item => item.name.toLowerCase() === name.toLowerCase())) {
    return { friends: existing, error: "That name is already on your list" };
  }
  const next = writeFriends([...existing, { name, group }], storage);
  return { friends: next };
}

export function removeFriend(name: string, storage: Storage = localStorage): Friend[] {
  const next = readFriends(storage).filter(item => item.name.toLowerCase() !== name.trim().toLowerCase());
  return writeFriends(next, storage);
}
