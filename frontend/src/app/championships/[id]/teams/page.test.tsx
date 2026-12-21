import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchAllChampionshipCategories } from "@/features/categories/server/api";
import type { ChampionshipCategory } from "@/features/categories/types";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import type { ChampionshipDetails } from "@/features/championships/types";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import {
  fetchChampionshipTeam,
  fetchChampionshipTeamPage,
} from "@/features/teams/server/api";
import type { ChampionshipTeam } from "@/features/teams/types";
import EditTeamPage from "../categories/[categoryId]/teams/[teamId]/edit/page";
import NewTeamPage from "./new/page";
import ChampionshipTeamsPage from "./page";

vi.mock("@/features/identity/server/admin-access", () => ({
  getAdminAccess: vi.fn(),
}));
vi.mock("@/features/categories/server/api", () => ({
  fetchAllChampionshipCategories: vi.fn(),
}));
vi.mock("@/features/championships/server/api", () => ({
  ChampionshipApiError: class ChampionshipApiError extends Error {
    constructor(readonly kind: string) {
      super(kind);
    }
  },
  fetchChampionshipDetails: vi.fn(),
}));
vi.mock("@/features/teams/server/api", () => ({
  fetchChampionshipTeam: vi.fn(),
  fetchChampionshipTeamPage: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("not-found");
  }),
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`);
  }),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const id = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";
const teamId = "33333333-3333-4333-8333-333333333333";
const profile = {
  localUserId: "7e757c2e-fd08-42a5-810c-6d35c6e1a7cf",
  displayName: "Ana",
  email: null,
};
const championship: ChampionshipDetails = {
  id,
  name: "Copa Local",
  startDate: null,
  endDate: null,
  location: null,
  status: "DRAFT" as const,
  isPublished: false,
  membershipRole: "OWNER" as const,
  description: null,
  timeZone: "America/Sao_Paulo",
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 0,
  effectivePermissions: ["READ_CHAMPIONSHIP"],
};
const category: ChampionshipCategory = {
  id: categoryId,
  championshipId: id,
  name: "Sub-15",
  teamCount: 0,
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 0,
};
const team: ChampionshipTeam = {
  id: teamId,
  championshipId: id,
  categoryId,
  name: "Águias FC",
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 0,
};
const accessMock = vi.mocked(getAdminAccess);
const categoriesMock = vi.mocked(fetchAllChampionshipCategories);
const detailsMock = vi.mocked(fetchChampionshipDetails);
const teamPageMock = vi.mocked(fetchChampionshipTeamPage);
const teamMock = vi.mocked(fetchChampionshipTeam);

function teamPageProps(searchParams: Record<string, string | string[]>) {
  return {
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve(searchParams),
  };
}

describe("team server routes", () => {
  beforeEach(() => {
    accessMock.mockResolvedValue({ kind: "authenticated", profile });
    categoriesMock.mockReset();
    detailsMock.mockReset();
    teamPageMock.mockReset();
    teamMock.mockReset();
    categoriesMock.mockResolvedValue([category]);
    detailsMock.mockResolvedValue(championship);
    teamPageMock.mockResolvedValue({ items: [team], nextCursor: null });
    teamMock.mockResolvedValue({ team, etag: '"0"' });
  });

  it("loads real teams and all categories for server-rendered filters", async () => {
    const html = renderToStaticMarkup(
      await ChampionshipTeamsPage(
        teamPageProps({ q: "Águias", categoryId, cursor: "cursor-1" }),
      ),
    );
    expect(detailsMock).toHaveBeenCalledWith(id);
    expect(categoriesMock).toHaveBeenCalledWith(id);
    expect(teamPageMock).toHaveBeenCalledWith(id, {
      categoryId,
      query: "Águias",
      cursor: "cursor-1",
      limit: 20,
    });
    expect(html).toContain("Águias FC");
    expect(html).toContain("Sub-15");
  });

  it("validates repeated and malformed filter parameters before API access", async () => {
    const repeated = renderToStaticMarkup(
      await ChampionshipTeamsPage(teamPageProps({ q: ["a", "b"] })),
    );
    const malformed = renderToStaticMarkup(
      await ChampionshipTeamsPage(teamPageProps({ categoryId: "invalid" })),
    );
    expect(repeated).toContain("Filtro inválido");
    expect(malformed).toContain("Revise a busca, a categoria e o cursor");
    expect(detailsMock).not.toHaveBeenCalled();
  });

  it("redirects unauthenticated users and handles unavailable sessions", async () => {
    accessMock.mockResolvedValueOnce({ kind: "unauthenticated" });
    await expect(ChampionshipTeamsPage(teamPageProps({}))).rejects.toThrow(
      "redirect:/login",
    );
    accessMock.mockResolvedValueOnce({ kind: "unavailable" });
    const html = renderToStaticMarkup(
      await ChampionshipTeamsPage(teamPageProps({})),
    );
    expect(html).toContain("Sua sessão continua protegida");
    expect(detailsMock).not.toHaveBeenCalled();
  });

  it("keeps inaccessible championships indistinguishable and reports other API errors", async () => {
    detailsMock.mockRejectedValueOnce(new ChampionshipApiError("not-found"));
    await expect(ChampionshipTeamsPage(teamPageProps({}))).rejects.toThrow(
      "not-found",
    );
    detailsMock.mockRejectedValueOnce(new ChampionshipApiError("forbidden"));
    const html = renderToStaticMarkup(
      await ChampionshipTeamsPage(teamPageProps({})),
    );
    expect(html).toContain("Acesso negado");
    expect(html).toContain("Tentar novamente");
  });

  it("restricts direct create routes using persisted MANAGE_TEAMS permission", async () => {
    detailsMock.mockResolvedValueOnce({
      ...championship,
      membershipRole: "COLLABORATOR",
      effectivePermissions: ["READ_CHAMPIONSHIP", "MANAGE_CATEGORIES"],
    });
    const html = renderToStaticMarkup(
      await NewTeamPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(html).toContain("Acesso somente para leitura");
    expect(categoriesMock).not.toHaveBeenCalled();
  });

  it("allows MANAGE_TEAMS while keeping category permission independent", async () => {
    detailsMock.mockResolvedValueOnce({
      ...championship,
      membershipRole: "COLLABORATOR",
      effectivePermissions: ["READ_CHAMPIONSHIP", "MANAGE_TEAMS"],
    });
    const html = renderToStaticMarkup(
      await NewTeamPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({ categoryId }),
      }),
    );
    expect(html).toContain("Nova equipe");
    expect(html).toContain("Sub-15");
    expect(html).not.toContain("Criar categoria");
  });

  it("requires a valid category and offers category creation only when allowed", async () => {
    categoriesMock.mockResolvedValueOnce([]);
    const ownerHtml = renderToStaticMarkup(
      await NewTeamPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(ownerHtml).toContain("Uma categoria é necessária");
    expect(ownerHtml).toContain("Criar categoria");
    categoriesMock.mockResolvedValueOnce([]);
    detailsMock.mockResolvedValueOnce({
      ...championship,
      membershipRole: "COLLABORATOR",
      effectivePermissions: ["READ_CHAMPIONSHIP", "MANAGE_TEAMS"],
    });
    const collaboratorHtml = renderToStaticMarkup(
      await NewTeamPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(collaboratorHtml).toContain("Uma categoria é necessária");
    expect(collaboratorHtml).not.toContain("Criar categoria");
  });

  it("loads a team for editing only after checking championship permission", async () => {
    const params = Promise.resolve({ id, categoryId, teamId });
    detailsMock.mockResolvedValueOnce({
      ...championship,
      membershipRole: "COLLABORATOR",
      effectivePermissions: ["READ_CHAMPIONSHIP", "MANAGE_CATEGORIES"],
    });
    const denied = renderToStaticMarkup(await EditTeamPage({ params }));
    expect(denied).toContain("Você pode consultar equipes");
    expect(teamMock).not.toHaveBeenCalled();

    detailsMock.mockResolvedValueOnce({
      ...championship,
      membershipRole: "COLLABORATOR",
      effectivePermissions: ["READ_CHAMPIONSHIP", "MANAGE_TEAMS"],
    });
    const allowed = renderToStaticMarkup(await EditTeamPage({ params }));
    expect(allowed).toContain("Editar equipe");
    expect(allowed).toContain('name="version" value="0"');
    expect(teamMock).toHaveBeenCalledWith(id, categoryId, teamId);
  });

  it("handles inaccessible team edit routes without revealing resource details", async () => {
    detailsMock.mockRejectedValueOnce(new ChampionshipApiError("not-found"));
    await expect(
      EditTeamPage({ params: Promise.resolve({ id, categoryId, teamId }) }),
    ).rejects.toThrow("not-found");
    detailsMock.mockRejectedValueOnce(new ChampionshipApiError("invalid"));
    const html = renderToStaticMarkup(
      await EditTeamPage({
        params: Promise.resolve({ id, categoryId, teamId }),
      }),
    );
    expect(html).toContain("Não foi possível carregar a equipe");
    expect(teamMock).not.toHaveBeenCalled();
  });

  it("rejects malformed or out-of-scope category selections", async () => {
    const invalid = renderToStaticMarkup(
      await NewTeamPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({ categoryId: "invalid" }),
      }),
    );
    expect(invalid).toContain("Categoria inválida");
    const unavailable = renderToStaticMarkup(
      await NewTeamPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({
          categoryId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        }),
      }),
    );
    expect(unavailable).toContain("Categoria indisponível");
  });
});
