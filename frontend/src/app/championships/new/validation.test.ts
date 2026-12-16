import { describe, expect, it } from "vitest";
import { readChampionshipForm } from "./validation";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

describe("championship form validation", () => {
  it("trims the required name and defaults to the approved Brazilian time zone", () => {
    const result = readChampionshipForm(form({ name: "  City Cup  " }));
    expect(result.values.name).toBe("City Cup");
    expect(result.values.timeZone).toBe("America/Sao_Paulo");
    expect(result.errors).toEqual({});
  });

  it("rejects blank names, overlong fields, and invalid dates", () => {
    const blank = readChampionshipForm(form({ name: "  " }));
    expect(blank.errors.name).toBeDefined();

    const limits = readChampionshipForm(
      form({
        name: "x".repeat(121),
        description: "d".repeat(2_001),
        location: "l".repeat(256),
      }),
    );
    expect(limits.errors).toMatchObject({
      name: expect.any(String),
      description: expect.any(String),
      location: expect.any(String),
    });

    const date = readChampionshipForm(
      form({ name: "Cup", startDate: "2026-02-01", endDate: "2026-01-31" }),
    );
    expect(date.errors.endDate).toBeDefined();
  });

  it("accepts equal dates and valid IANA zones, and rejects a lone date or invalid zone", () => {
    const equal = readChampionshipForm(
      form({
        name: "Cup",
        startDate: "2026-02-01",
        endDate: "2026-02-01",
        timeZone: "America/Sao_Paulo",
      }),
    );
    expect(equal.errors).toEqual({});

    const invalid = readChampionshipForm(
      form({ name: "Cup", startDate: "2026-02-01", timeZone: "Not/AZone" }),
    );
    expect(invalid.errors.startDate).toBeDefined();
    expect(invalid.errors.timeZone).toBeDefined();

    const validIana = readChampionshipForm(
      form({ name: "Cup", timeZone: "Europe/Paris" }),
    );
    expect(validIana.errors.timeZone).toBeUndefined();
  });
});
