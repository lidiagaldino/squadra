import { describe, expect, it, vi } from "vitest";
import { EMPTY_CHAMPIONSHIP_FORM } from "@/features/championships/action-types";
import { quarkusFetch } from "@/lib/server/quarkus-client";
import { createChampionshipAction } from "./create-actions";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/quarkus-client", () => ({
  quarkusFetch: vi.fn(),
}));

const quarkusFetchMock = vi.mocked(quarkusFetch);
const success = {
  id: "73a5cf2c-cf06-47e1-9f91-a5fdb4a59b04",
  name: "City Cup",
  description: null,
  startDate: null,
  endDate: null,
  location: null,
  timeZone: "America/Sao_Paulo",
  status: "DRAFT",
  isPublished: false,
  createdAt: "2026-12-16T12:00:00Z",
  updatedAt: "2026-12-16T12:00:00Z",
};

describe("server-side championship creation action", () => {
  function form(values: Record<string, string>) {
    const data = new FormData();
    for (const [field, value] of Object.entries(values)) data.set(field, value);
    return data;
  }

  it("validates before contacting the backend", async () => {
    quarkusFetchMock.mockReset();
    const state = await createChampionshipAction(
      { kind: "idle", values: EMPTY_CHAMPIONSHIP_FORM },
      form({ name: " " }),
    );

    expect(state.kind).toBe("invalid");
    expect(quarkusFetchMock).not.toHaveBeenCalled();
  });

  it("provisions identity and posts only approved fields through the shared server transport", async () => {
    quarkusFetchMock.mockReset();
    quarkusFetchMock
      .mockResolvedValueOnce(new Response(null, { status: 201 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(success), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      );

    const state = await createChampionshipAction(
      { kind: "idle", values: EMPTY_CHAMPIONSHIP_FORM },
      form({ name: " City Cup ", timeZone: "America/Sao_Paulo" }),
    );

    expect(state).toEqual({ kind: "created", championship: success });
    expect(quarkusFetchMock).toHaveBeenCalledTimes(2);
    expect(quarkusFetchMock.mock.calls[0]).toEqual([
      "/api/v1/me/provision",
      { method: "POST" },
    ]);
    expect(quarkusFetchMock.mock.calls[1]?.[0]).toBe("/api/v1/championships");
    expect(quarkusFetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    const body = JSON.parse(
      String(quarkusFetchMock.mock.calls[1]?.[1]?.body),
    ) as Record<string, unknown>;
    expect(body).toEqual({
      name: "City Cup",
      description: null,
      startDate: null,
      endDate: null,
      location: null,
      timeZone: "America/Sao_Paulo",
    });
    expect(JSON.stringify(state)).not.toContain("server-secret-token");
  });

  it("returns contextual errors without exposing backend response text", async () => {
    quarkusFetchMock.mockReset();
    quarkusFetchMock
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response("database secret", { status: 400 }));

    const state = await createChampionshipAction(
      { kind: "idle", values: EMPTY_CHAMPIONSHIP_FORM },
      form({ name: "City Cup" }),
    );

    expect(state.kind).toBe("error");
    expect(JSON.stringify(state)).not.toContain("database secret");
    expect(JSON.stringify(state)).toContain("Revise os campos");
  });
});
