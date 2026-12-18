import { describe, expect, it } from "vitest";
import {
  STUDENT_EXTRAS_KEY,
  clearStudentUrn,
  normalizeUrn,
  readStudentExtras,
  saveStudentUrn,
} from "./student-extras-storage";

function fakeStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, String(value)),
    removeItem: (key: string) => void values.delete(key),
  };
}

describe("normalizeUrn", () => {
  it("trims and strips inner whitespace", () => {
    expect(normalizeUrn("  2411987  ")).toBe("2411987");
    expect(normalizeUrn("2411 987")).toBe("2411987");
    expect(normalizeUrn("   ")).toBe("");
  });

  it("caps at 32 characters", () => {
    expect(normalizeUrn("x".repeat(40))).toHaveLength(32);
  });
});

describe("student extras storage", () => {
  it("starts empty and round-trips a saved URN", () => {
    const storage = fakeStorage();
    expect(readStudentExtras(storage)).toEqual({ urn: null, updatedAt: null });

    const saved = saveStudentUrn(storage, " 241198707 ");
    expect(saved.urn).toBe("241198707");
    expect(typeof saved.updatedAt).toBe("number");
    expect(storage.getItem(STUDENT_EXTRAS_KEY)).toContain("241198707");

    expect(readStudentExtras(storage)).toEqual(saved);
  });

  it("rejects a blank URN", () => {
    const storage = fakeStorage();
    expect(() => saveStudentUrn(storage, "   ")).toThrow("Enter your URN");
    expect(readStudentExtras(storage).urn).toBeNull();
  });

  it("clears the saved URN", () => {
    const storage = fakeStorage();
    saveStudentUrn(storage, "241198707");
    expect(clearStudentUrn(storage)).toEqual({ urn: null, updatedAt: null });
    expect(readStudentExtras(storage).urn).toBeNull();
    expect(storage.getItem(STUDENT_EXTRAS_KEY)).toBeNull();
  });

  it("falls back to empty extras on corrupted data", () => {
    expect(readStudentExtras(fakeStorage({ [STUDENT_EXTRAS_KEY]: "not json" })).urn).toBeNull();
    expect(readStudentExtras(fakeStorage({ [STUDENT_EXTRAS_KEY]: JSON.stringify({ urn: 42 }) })).urn).toBeNull();
    expect(readStudentExtras(fakeStorage({ [STUDENT_EXTRAS_KEY]: JSON.stringify("x") })).urn).toBeNull();
  });
});
