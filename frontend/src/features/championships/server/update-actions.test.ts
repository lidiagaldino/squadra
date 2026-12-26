import { beforeEach, describe, expect, it, vi } from "vitest";
import { editFormValues } from "@/features/championships/edit-action-types";
import { updateChampionshipDetails } from "@/features/championships/server/api";
import { updateChampionshipAction } from "./update-actions";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/championships/server/api", () => ({
  ChampionshipApiError: class ChampionshipApiError extends Error {
    constructor(readonly kind: string) {
      super(kind);
    }
  },
  updateChampionshipDetails: vi.fn(),
}));

const updateDetailsMock = vi.mocked(updateChampionshipDetails);

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [field, value] of Object.entries(values)) data.set(field, value);
  return data;
}

const championship = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Updated Cup",
  description: null,
  startDate: null,
  endDate: null,
  location: null,
  timeZone: "America/Sao_Paulo",
  status: "DRAFT" as const,
  isPublished: false as const,
  membershipRole: "OWNER" as const,
  effectivePermissions: ["READ_CHAMPIONSHIP", "EDIT_CHAMPIONSHIP"] as [
    "READ_CHAMPIONSHIP",
    "EDIT_CHAMPIONSHIP",
  ],
  createdAt: "2026-01-10T12:00:00Z",
  updatedAt: "2026-01-12T12:00:00Z",
  version: 4,
};

describe("server-side championship edit action", () => {
  beforeEach(() => updateDetailsMock.mockReset());

  it("validates fields, uses the initial version, and revalidates dashboard and detail paths", async () => {
    updateDetailsMock.mockResolvedValue(championship);
    const state = await updateChampionshipAction(
      championship.id,
      3,
      { kind: "idle", values: editFormValues(championship) },
      form({
        name: " Updated Cup ",
        description: "",
        startDate: "",
        endDate: "",
        location: "",
        timeZone: "America/Sao_Paulo",
      }),
    );

    expect(state.kind).toBe("updated");
    expect(updateDetailsMock).toHaveBeenCalledWith(championship.id, 3, {
      name: "Updated Cup",
      description: null,
      startDate: null,
      endDate: null,
      location: null,
      timeZone: "America/Sao_Paulo",
    });
    const { revalidatePath } = await import("next/cache");
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard");
    expect(revalidatePath).toHaveBeenCalledWith(
      `/championships/${championship.id}`,
    );
    expect(revalidatePath).toHaveBeenCalledWith(
      `/championships/${championship.id}/edit`,
    );
  });

  it("returns validation feedback before making a server API request", async () => {
    const state = await updateChampionshipAction(
      championship.id,
      3,
      { kind: "idle", values: editFormValues(championship) },
      form({ name: " ", timeZone: "America/Sao_Paulo" }),
    );

    expect(state.kind).toBe("invalid");
    expect(JSON.stringify(state)).toContain("Informe o nome do campeonato.");
    expect(updateDetailsMock).not.toHaveBeenCalled();
  });
});
