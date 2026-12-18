/**
 * Student details that cannot be fetched from any college source and are
 * therefore entered by the student and kept only on their own device.
 * Currently just the URN (University Roll Number).
 */
export const STUDENT_EXTRAS_KEY = "nextlecture:student-extras";

export type StudentExtras = {
  /** University Roll Number as typed by the student; null until saved. */
  urn: string | null;
  /** Epoch ms of the last save, null when nothing was ever saved. */
  updatedAt: number | null;
};

type StorageLike = Pick<Storage, "getItem" | "setItem"> & Partial<Pick<Storage, "removeItem">>;

const EMPTY_EXTRAS: StudentExtras = { urn: null, updatedAt: null };

/** Trims and caps user-typed URN input; returns "" for blank input. */
export function normalizeUrn(raw: string): string {
  return raw.trim().replace(/\s+/g, "").slice(0, 32);
}

function isStudentExtras(value: unknown): value is StudentExtras {
  if (!value || typeof value !== "object") return false;
  const extras = value as Partial<StudentExtras>;
  return (
    (extras.urn === null || typeof extras.urn === "string") &&
    (extras.updatedAt === null || typeof extras.updatedAt === "number")
  );
}

export function readStudentExtras(storage: StorageLike): StudentExtras {
  try {
    const raw = storage.getItem(STUDENT_EXTRAS_KEY);
    if (!raw) return { ...EMPTY_EXTRAS };
    const parsed = JSON.parse(raw) as unknown;
    if (!isStudentExtras(parsed)) return { ...EMPTY_EXTRAS };
    return { urn: parsed.urn ? normalizeUrn(parsed.urn) || null : null, updatedAt: parsed.updatedAt };
  } catch {
    return { ...EMPTY_EXTRAS };
  }
}

export function saveStudentUrn(storage: StorageLike, rawUrn: string): StudentExtras {
  const urn = normalizeUrn(rawUrn);
  if (!urn) throw new Error("Enter your URN first.");
  const extras: StudentExtras = { urn, updatedAt: Date.now() };
  storage.setItem(STUDENT_EXTRAS_KEY, JSON.stringify(extras));
  return extras;
}

export function clearStudentUrn(storage: StorageLike): StudentExtras {
  storage.removeItem?.(STUDENT_EXTRAS_KEY);
  // Fallback when removeItem is unavailable (tests / partial Storage mocks).
  if (!storage.removeItem) storage.setItem(STUDENT_EXTRAS_KEY, "");
  return { ...EMPTY_EXTRAS };
}
