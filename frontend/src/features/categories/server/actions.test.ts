import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createChampionshipCategory,
  fetchChampionshipCategory,
  removeChampionshipCategory,
  updateChampionshipCategory,
} from "@/features/categories/server/api";
import { ChampionshipApiError } from "@/features/championships/server/api";
import {
  createCategoryAction,
  removeCategoryAction,
  updateCategoryAction,
} from "./actions";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/championships/server/api", () => ({
  ChampionshipApiError: class ChampionshipApiError extends Error {
    constructor(
      readonly kind: string,
      readonly code?: string,
    ) {
      super(kind);
    }
  },
}));
vi.mock("@/features/categories/server/api", () => ({
  createChampionshipCategory: vi.fn(),
  fetchChampionshipCategory: vi.fn(),
  removeChampionshipCategory: vi.fn(),
  updateChampionshipCategory: vi.fn(),
}));

const championshipId = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";
const category = {
  id: categoryId,
  championshipId,
  name: "Sub-15",
  teamCount: 0,
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 5,
};
const createMock = vi.mocked(createChampionshipCategory);
const fetchMock = vi.mocked(fetchChampionshipCategory);
const removeMock = vi.mocked(removeChampionshipCategory);
const updateMock = vi.mocked(updateChampionshipCategory);

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("category server actions", () => {
  beforeEach(() => {
    createMock.mockReset();
    fetchMock.mockReset();
    removeMock.mockReset();
    updateMock.mockReset();
  });

  it("validates creation and preserves values on a duplicate-name conflict", async () => {
    const invalid = await createCategoryAction(
      championshipId,
      { kind: "idle" },
      form({ name: "x", justification: "motivo" }),
    );
    expect(invalid).toMatchObject({ kind: "invalid" });
    expect(createMock).not.toHaveBeenCalled();

    createMock.mockRejectedValue(
      new ChampionshipApiError("conflict", "CATEGORY_NAME_ALREADY_EXISTS"),
    );
    const duplicate = await createCategoryAction(
      championshipId,
      { kind: "idle" },
      form({ name: "Sub-15", justification: " Organização " }),
    );
    expect(duplicate).toMatchObject({
      kind: "error",
      message: "Já existe uma categoria com esse nome neste campeonato.",
      values: { name: "Sub-15", justification: " Organização " },
    });
    expect(createMock).toHaveBeenCalledWith(
      championshipId,
      "Sub-15",
      " Organização ",
    );
  });

  it("creates a category and revalidates the category listing", async () => {
    createMock.mockResolvedValue({ category, etag: '"5"' });
    const state = await createCategoryAction(
      championshipId,
      { kind: "idle" },
      form({ name: "Sub-15", justification: "Nova estrutura" }),
    );
    expect(state).toMatchObject({ kind: "created", category });
    const { revalidatePath } = await import("next/cache");
    expect(revalidatePath).toHaveBeenCalledWith(
      `/championships/${championshipId}/categories`,
    );
  });

  it("updates with the expected version, and no-op edits may omit justification", async () => {
    updateMock.mockResolvedValue({ category, etag: '"5"' });
    fetchMock.mockResolvedValue({ category, etag: '"5"' });
    const state = await updateCategoryAction(
      championshipId,
      categoryId,
      { kind: "idle" },
      form({
        name: "Sub-15",
        originalName: "  Sub-15  ",
        justification: "",
        version: "4",
      }),
    );
    expect(state).toMatchObject({ kind: "saved", category });
    expect(updateMock).toHaveBeenCalledWith(
      championshipId,
      categoryId,
      4,
      "Sub-15",
      "",
    );
  });

  it("uses the committed version returned by a successful update", async () => {
    updateMock.mockResolvedValue({
      category: { ...category, name: "Sub-16", version: 6 },
      etag: '"6"',
    });
    const state = await updateCategoryAction(
      championshipId,
      categoryId,
      { kind: "idle" },
      form({
        name: "Sub-16",
        originalName: "Sub-15",
        justification: "Ajustar categoria",
        version: "5",
      }),
    );
    expect(state).toMatchObject({
      kind: "saved",
      category: { name: "Sub-16", version: 6 },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires a reason for effective updates and exposes stale data for explicit review", async () => {
    const invalid = await updateCategoryAction(
      championshipId,
      categoryId,
      { kind: "idle" },
      form({
        name: "Sub-16",
        originalName: "Sub-15",
        justification: " ",
        version: "4",
      }),
    );
    expect(invalid.kind).toBe("invalid");
    expect(updateMock).not.toHaveBeenCalled();

    updateMock.mockRejectedValue(new ChampionshipApiError("stale-version"));
    fetchMock.mockResolvedValue({
      category: { ...category, name: "Sub-15 Atualizada", version: 6 },
      etag: '"6"',
    });
    const state = await updateCategoryAction(
      championshipId,
      categoryId,
      { kind: "idle" },
      form({
        name: "Sub-16",
        originalName: "Sub-15",
        justification: "Alteração",
        version: "4",
      }),
    );
    expect(state).toMatchObject({
      kind: "conflict",
      currentCategory: { version: 6, name: "Sub-15 Atualizada" },
      values: { name: "Sub-16", justification: "Alteração" },
    });
    expect(fetchMock).toHaveBeenCalledWith(championshipId, categoryId);
  });

  it("requires a removal reason and preserves dependency conflicts", async () => {
    const invalid = await removeCategoryAction(
      championshipId,
      categoryId,
      { kind: "idle" },
      form({ version: "5", justification: " " }),
    );
    expect(invalid.kind).toBe("invalid");
    expect(removeMock).not.toHaveBeenCalled();

    removeMock.mockRejectedValue(
      new ChampionshipApiError("conflict", "CATEGORY_HAS_DEPENDENCIES"),
    );
    const state = await removeCategoryAction(
      championshipId,
      categoryId,
      { kind: "idle" },
      form({ version: "5", justification: "Manter registros" }),
    );
    expect(state).toMatchObject({
      kind: "dependency",
      values: { justification: "Manter registros" },
    });
  });

  it("keeps removal feedback available before refreshing the deleted category", async () => {
    removeMock.mockResolvedValue(undefined);
    const { revalidatePath } = await import("next/cache");
    vi.mocked(revalidatePath).mockClear();

    const state = await removeCategoryAction(
      championshipId,
      categoryId,
      { kind: "idle" },
      form({ version: "5", justification: "Remover categoria vazia" }),
    );

    expect(state).toMatchObject({ kind: "removed" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("does not retry removal after a stale response and returns the version for explicit confirmation", async () => {
    removeMock.mockRejectedValue(new ChampionshipApiError("stale-version"));
    fetchMock.mockResolvedValue({
      category: { ...category, version: 6 },
      etag: '"6"',
    });
    const state = await removeCategoryAction(
      championshipId,
      categoryId,
      { kind: "idle" },
      form({ version: "5", justification: "Encerramento" }),
    );
    expect(state).toMatchObject({
      kind: "conflict",
      currentCategory: { version: 6 },
      values: { justification: "Encerramento" },
    });
    expect(removeMock).toHaveBeenCalledOnce();
  });
});
