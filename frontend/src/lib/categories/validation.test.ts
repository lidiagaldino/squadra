import { describe, expect, it } from "vitest";
import {
  categoryNameLength,
  normalizeCategoryName,
  validateCategoryJustification,
  validateCategoryName,
  validateCategoryQuery,
} from "./validation";

describe("category input normalization", () => {
  it("trims and collapses whitespace while preserving case and accents", () => {
    expect(normalizeCategoryName("  Sub   15   Feminino ")).toBe(
      "Sub 15 Feminino",
    );
    expect(normalizeCategoryName("  ÁGUIAS  ")).toBe("ÁGUIAS");
  });

  it("counts Unicode code points after normalization for names", () => {
    expect(categoryNameLength("  😀  ")).toBe(1);
    expect(categoryNameLength(" 😀 😀 ")).toBe(3);
    expect(validateCategoryName(" 😀 ")).toContain("2 a 60");
    expect(validateCategoryName(" a ")).toContain("2 a 60");
    expect(validateCategoryName("😀".repeat(60))).toBeNull();
    expect(validateCategoryName("x".repeat(61))).toContain("2 a 60");
  });

  it("requires nonblank justifications of at most 500 code points", () => {
    expect(validateCategoryJustification("   ")).toBe(
      "Informe uma justificativa.",
    );
    expect(validateCategoryJustification(" motivo ")).toBeNull();
    expect(validateCategoryJustification("😀".repeat(500))).toBeNull();
    expect(validateCategoryJustification("😀".repeat(501))).toContain("500");
  });

  it("validates partial query size after whitespace normalization", () => {
    expect(validateCategoryQuery("  sub   15 ")).toBeNull();
    expect(validateCategoryQuery(" ")).toContain("1 a 100");
    expect(validateCategoryQuery("😀".repeat(100))).toBeNull();
    expect(validateCategoryQuery("😀".repeat(101))).toContain("1 a 100");
  });
});
