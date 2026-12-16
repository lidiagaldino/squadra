import { describe, expect, it, vi } from "vitest";
import { EMPTY_CHAMPIONSHIP_FORM } from "@/app/championships/new/action-types";
import { ChampionshipApiError } from "@/lib/api/championships";
import { editFailureState } from "./failure-state";

vi.mock("server-only", () => ({}));

describe("championship edit failure state", () => {
  it("preserves submitted fields after a stale-version conflict", () => {
    const values = { ...EMPTY_CHAMPIONSHIP_FORM, name: "My unsaved revision" };

    const state = editFailureState(
      new ChampionshipApiError("conflict"),
      values,
    );

    expect(state.kind).toBe("conflict");
    if (state.kind !== "conflict") throw new Error("expected conflict state");
    expect(state.values).toEqual(values);
    expect(state.message).toContain("Seus valores foram mantidos");
    expect(state.message).toContain("abra a edição novamente");
  });

  it("returns safe contextual messages for inaccessible and invalid results", () => {
    const values = { ...EMPTY_CHAMPIONSHIP_FORM, name: "Draft" };

    expect(
      editFailureState(new ChampionshipApiError("not-found"), values),
    ).toMatchObject({
      kind: "error",
      values,
      message: "Este campeonato não está disponível.",
    });
    const forbidden = editFailureState(
      new ChampionshipApiError("forbidden"),
      values,
    );
    if (forbidden.kind === "idle" || forbidden.kind === "updated") {
      throw new Error("expected error state");
    }
    expect(forbidden.message).toContain("não tem permissão");
    const invalid = editFailureState(
      new ChampionshipApiError("invalid"),
      values,
    );
    if (invalid.kind === "idle" || invalid.kind === "updated") {
      throw new Error("expected error state");
    }
    expect(invalid.message).toContain("Revise os campos");
    const unexpected = editFailureState(new Error("database password"), values);
    if (unexpected.kind === "idle" || unexpected.kind === "updated") {
      throw new Error("expected error state");
    }
    expect(unexpected.message).not.toContain("database password");
  });
});
