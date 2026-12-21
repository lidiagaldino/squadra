import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchChampionshipCategory,
  fetchChampionshipCategoryPage,
} from "@/features/categories/server/api";
import { fetchChampionshipDetails } from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import EditCategoryPage from "./[categoryId]/edit/page";
import NewCategoryPage from "./new/page";
import CategoriesPage from "./page";

vi.mock("@/features/identity/server/admin-access", () => ({
  getAdminAccess: vi.fn(),
}));
vi.mock("@/features/championships/server/api", () => ({
  ChampionshipApiError: class ChampionshipApiError extends Error {
    constructor(readonly kind: string) {
      super(kind);
    }
  },
  fetchChampionshipDetails: vi.fn(),
}));
vi.mock("@/features/categories/server/api", () => ({
  fetchChampionshipCategory: vi.fn(),
  fetchChampionshipCategoryPage: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("not-found");
  }),
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`);
  }),
  useRouter: () => ({ push: vi.fn() }),
}));

const championshipId = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";
const getAdminMock = vi.mocked(getAdminAccess);
const getChampionshipMock = vi.mocked(fetchChampionshipDetails);
const getCategoriesMock = vi.mocked(fetchChampionshipCategoryPage);
const getCategoryMock = vi.mocked(fetchChampionshipCategory);
const championship = {
  id: championshipId,
  name: "Copa das Mulheres",
  description: null,
  startDate: null,
  endDate: null,
  location: null,
  timeZone: "America/Sao_Paulo",
  status: "DRAFT" as const,
  isPublished: false as const,
  membershipRole: "COLLABORATOR" as const,
  effectivePermissions: ["READ_CHAMPIONSHIP"] as ["READ_CHAMPIONSHIP"],
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 0,
};

describe("category server routes", () => {
  beforeEach(() => {
    getAdminMock.mockResolvedValue({
      kind: "authenticated",
      profile: {
        localUserId: "33333333-3333-4333-8333-333333333333",
        displayName: "Organizadora",
        email: null,
      },
    });
    getChampionshipMock.mockReset();
    getCategoriesMock.mockReset();
    getCategoryMock.mockReset();
  });

  it("loads real category data for an active read-only member without mutation controls", async () => {
    getChampionshipMock.mockResolvedValue(championship);
    getCategoriesMock.mockResolvedValue({
      items: [
        {
          id: categoryId,
          championshipId,
          name: "Sub-15",
          teamCount: 0,
          createdAt: "2026-12-01T12:00:00Z",
          updatedAt: "2026-12-01T12:00:00Z",
          version: 0,
        },
      ],
      nextCursor: null,
    });
    const html = renderToStaticMarkup(
      await CategoriesPage({
        params: Promise.resolve({ id: championshipId }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(getCategoriesMock).toHaveBeenCalledWith(championshipId, {
      query: null,
      cursor: null,
      limit: 20,
    });
    expect(html).toContain("Sub-15");
    expect(html).toContain("0 equipes");
    expect(html).not.toContain("Nova categoria");
    expect(html).not.toContain("Remover");
  });

  it("checks effective category permission before serving create and edit routes", async () => {
    getChampionshipMock.mockResolvedValue(championship);
    const newHtml = renderToStaticMarkup(
      await NewCategoryPage({
        params: Promise.resolve({ id: championshipId }),
      }),
    );
    expect(newHtml).toContain("Acesso somente para leitura");

    const editHtml = renderToStaticMarkup(
      await EditCategoryPage({
        params: Promise.resolve({ id: championshipId, categoryId }),
      }),
    );
    expect(editHtml).toContain("Acesso somente para leitura");
    expect(getCategoryMock).not.toHaveBeenCalled();
  });

  it("allows an explicit MANAGE_CATEGORIES grant to enter the forms", async () => {
    getChampionshipMock.mockResolvedValue({
      ...championship,
      effectivePermissions: ["READ_CHAMPIONSHIP", "MANAGE_CATEGORIES"],
    });
    getCategoryMock.mockResolvedValue({
      category: {
        id: categoryId,
        championshipId,
        name: "Sub-15",
        teamCount: 0,
        createdAt: "2026-12-01T12:00:00Z",
        updatedAt: "2026-12-01T12:00:00Z",
        version: 4,
      },
      etag: '"4"',
    });
    const newHtml = renderToStaticMarkup(
      await NewCategoryPage({
        params: Promise.resolve({ id: championshipId }),
      }),
    );
    const editHtml = renderToStaticMarkup(
      await EditCategoryPage({
        params: Promise.resolve({ id: championshipId, categoryId }),
      }),
    );
    expect(newHtml).toContain("Criar categoria");
    expect(editHtml).toContain("Editar categoria");
    expect(getCategoryMock).toHaveBeenCalledWith(championshipId, categoryId);
  });
});
