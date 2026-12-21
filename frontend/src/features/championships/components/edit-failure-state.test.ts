import { describe, expect, it, vi } from "vitest";
import { EMPTY_CHAMPIONSHIP_FORM } from "@/features/championships/action-types";
import { ChampionshipApiError } from "@/features/championships/server/api";
import { editFailureState } from "./edit-failure-state";

vi.mock("server-only", () => ({}));

describe("championship edit failure state", () => {
  it("preserves submitted fields after a 412 stale-version response", () => {
    const values = { ...EMPTY_CHAMPIONSHIP_FORM, name: "My unsaved revision" };

    const state = editFailureState(
      new ChampionshipApiError("stale-version"),
      values,
    );

    expect(state.kind).toBe("conflict");
    if (state.kind !== "conflict") throw new Error("expected conflict state");
    expect(state.values).toEqual(values);
    expect(state.message).toContain("Seus valores foram mantidos");
    expect(state.message).toContain("abra a edição novamente");
  });

  it("does not present independent 409 conflicts as stale-version recovery", () => {
    const values = { ...EMPTY_CHAMPIONSHIP_FORM, name: "Keep my input" };
    const state = editFailureState(
      new ChampionshipApiError("conflict"),
      values,
    );

    expect(state.kind).toBe("error");
    if (state.kind !== "error") throw new Error("expected generic error state");
    expect(state.values).toEqual(values);
    expect(state.message).toContain("conflita com uma regra");
  });

  it("asks the organizer to refresh after a 428 missing-precondition response", () => {
    const values = { ...EMPTY_CHAMPIONSHIP_FORM, name: "Keep my input" };
    const state = editFailureState(
      new ChampionshipApiError("precondition-required"),
      values,
    );

    expect(state.kind).toBe("error");
    if (state.kind !== "error") throw new Error("expected error state");
    expect(state.values).toEqual(values);
    expect(state.message).toContain("Atualize a página");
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
