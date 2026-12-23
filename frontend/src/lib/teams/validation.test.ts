import { describe, expect, it } from "vitest";
import {
  normalizeTeamName,
  teamNameLength,
  validateTeamJustification,
  validateTeamName,
  validateTeamQuery,
} from "./validation";

describe("team form validation", () => {
  it("normalizes whitespace while preserving casing and accents", () => {
    expect(normalizeTeamName("  Águias   FC ")).toBe("Águias FC");
    expect(teamNameLength(" 🏆 ")).toBe(1);
  });

  it("validates normalized name boundaries", () => {
    expect(validateTeamName(" ")).not.toBeNull();
    expect(validateTeamName("A")).not.toBeNull();
    expect(validateTeamName("Ab")).toBeNull();
    expect(validateTeamName("a".repeat(100))).toBeNull();
    expect(validateTeamName("a".repeat(101))).not.toBeNull();
  });

  it("requires a nonblank justification of at most 500 characters", () => {
    expect(validateTeamJustification("  ")).toBe("Informe uma justificativa.");
    expect(validateTeamJustification("Motivo")).toBeNull();
    expect(validateTeamJustification("a".repeat(500))).toBeNull();
    expect(validateTeamJustification("a".repeat(501))).not.toBeNull();
  });

  it("validates search length after normalization", () => {
    expect(validateTeamQuery("  Águias   ")).toBeNull();
    expect(validateTeamQuery(" ")).not.toBeNull();
    expect(validateTeamQuery("x".repeat(100))).toBeNull();
    expect(validateTeamQuery("x".repeat(101))).not.toBeNull();
  });
});
