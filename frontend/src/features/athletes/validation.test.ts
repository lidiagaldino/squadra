import { describe, expect, it } from "vitest";
import {
  athleteNameLength,
  normalizeAthleteName,
  validateAthleteJustification,
  validateAthleteName,
  validateAthleteQuery,
} from "./validation";

describe("athlete form validation", () => {
  it("normalizes Java-compatible whitespace without changing display casing or accents", () => {
    expect(normalizeAthleteName("\u00a0  Ágata\u2003  Lima \t")).toBe(
      "Ágata Lima",
    );
  });

  it("counts Unicode code points instead of UTF-16 code units", () => {
    expect(athleteNameLength("😀")).toBe(1);
    expect(validateAthleteName("😀a")).toBeNull();
    expect(validateAthleteName("😀")).not.toBeNull();
    expect(validateAthleteName("a".repeat(121))).not.toBeNull();
    expect(validateAthleteName("😀".repeat(120))).toBeNull();
  });

  it("validates required reason and query with Unicode code point limits", () => {
    expect(validateAthleteJustification(" \t ")).toBe(
      "Informe uma justificativa.",
    );
    expect(validateAthleteJustification("😀".repeat(500))).toBeNull();
    expect(validateAthleteJustification("😀".repeat(501))).not.toBeNull();
    expect(validateAthleteQuery("   ")).not.toBeNull();
    expect(validateAthleteQuery("😀".repeat(100))).toBeNull();
    expect(validateAthleteQuery("😀".repeat(101))).not.toBeNull();
  });
});
