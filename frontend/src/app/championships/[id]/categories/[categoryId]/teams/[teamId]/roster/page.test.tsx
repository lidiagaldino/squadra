import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchChampionshipCategory } from "@/features/categories/server/api";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import {
  fetchAllChampionshipRosterCount,
  fetchChampionshipRosterPage,
} from "@/features/rosters/server/api";
import { fetchChampionshipTeam } from "@/features/teams/server/api";
import TeamRosterPage from "./page";

vi.mock("@/features/identity/server/admin-access", () => ({
  getAdminAccess: vi.fn(),
}));
vi.mock("@/features/categories/server/api", () => ({
  fetchChampionshipCategory: vi.fn(),
}));
vi.mock("@/features/championships/server/api", () => ({
  ChampionshipApiError: class ChampionshipApiError extends Error {
    constructor(readonly kind: string) {
      super(kind);
    }
  },
  fetchChampionshipDetails: vi.fn(),
}));
vi.mock("@/features/rosters/server/api", () => ({
  fetchAllChampionshipRosterCount: vi.fn(),
  fetchChampionshipRosterPage: vi.fn(),
}));
vi.mock("@/features/teams/server/api", () => ({
  fetchChampionshipTeam: vi.fn(),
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
const athleteId = "44444444-4444-4444-8444-444444444444";
const membershipId = "55555555-5555-4555-8555-555555555555";
const profile = {
  localUserId: "66666666-6666-4666-8666-666666666666",
  displayName: "Organizadora",
  email: null,
};
const championship = {
  id,
  name: "Copa das Mulheres",
  description: null,
  startDate: null,
  endDate: null,
  location: null,
  timeZone: "America/Sao_Paulo",
  status: "DRAFT" as const,
  isPublished: false as const,
  membershipRole: "OWNER" as const,
  effectivePermissions: ["READ_CHAMPIONSHIP"] as ["READ_CHAMPIONSHIP"],
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 1,
};
const category = {
  id: categoryId,
  championshipId: id,
  name: "Sub-15",
  teamCount: 1,
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 1,
};
const team = {
  id: teamId,
  championshipId: id,
  categoryId,
  name: "Panteras FC",
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 1,
};
const page = {
  items: [
    {
      membershipId,
      athleteId,
      fullName: "Ágata Lima",
      shirtNumber: 0,
      associatedAt: "2026-12-01T12:00:00Z",
      version: 2,
    },
  ],
  nextCursor: null,
};

const accessMock = vi.mocked(getAdminAccess);
const detailsMock = vi.mocked(fetchChampionshipDetails);
const categoryMock = vi.mocked(fetchChampionshipCategory);
const teamMock = vi.mocked(fetchChampionshipTeam);
const rosterPageMock = vi.mocked(fetchChampionshipRosterPage);
const rosterCountMock = vi.mocked(fetchAllChampionshipRosterCount);

function props(searchParams: Record<string, string | string[]> = {}) {
  return {
    params: Promise.resolve({ id, categoryId, teamId }),
    searchParams: Promise.resolve(searchParams),
  };
}

describe("team roster server route", () => {
  beforeEach(() => {
    accessMock.mockResolvedValue({ kind: "authenticated", profile });
    detailsMock.mockReset().mockResolvedValue(championship);
    categoryMock.mockReset().mockResolvedValue({ category, etag: '"1"' });
    teamMock.mockReset().mockResolvedValue({ team, etag: '"1"' });
    rosterPageMock.mockReset().mockResolvedValue(page);
    rosterCountMock.mockReset().mockResolvedValue(1);
  });

  it("loads the server-provided roster and count using bounded query options", async () => {
    const html = renderToStaticMarkup(
      await TeamRosterPage(props({ q: "Ágata", cursor: "page-2" })),
    );
    expect(rosterPageMock).toHaveBeenCalledWith(id, categoryId, teamId, {
      query: "Ágata",
      cursor: "page-2",
      limit: 20,
    });
    expect(rosterCountMock).toHaveBeenCalledWith(id, categoryId, teamId);
    expect(html).toContain("Elenco atual · 1 atleta");
    expect(html).toContain("Ágata Lima");
    expect(html).toContain("Camisa 0");
  });

  it("rejects repeated query parameters before calling the backend", async () => {
    const html = renderToStaticMarkup(
      await TeamRosterPage(props({ q: ["Ágata", "outra"] })),
    );
    expect(html).toContain("Busca inválida");
    expect(detailsMock).not.toHaveBeenCalled();
  });

  it("redirects missing sessions and shows a sanitized unavailable state", async () => {
    accessMock.mockResolvedValueOnce({ kind: "unauthenticated" });
    await expect(TeamRosterPage(props())).rejects.toThrow("redirect:/login");
    accessMock.mockResolvedValueOnce({ kind: "unavailable" });
    const html = renderToStaticMarkup(await TeamRosterPage(props()));
    expect(html).toContain("Sua sessão continua protegida");
    expect(detailsMock).not.toHaveBeenCalled();
  });

  it("keeps inaccessible championships indistinguishable and handles forbidden access", async () => {
    detailsMock.mockRejectedValueOnce(new ChampionshipApiError("not-found"));
    await expect(TeamRosterPage(props())).rejects.toThrow("not-found");
    detailsMock.mockRejectedValueOnce(new ChampionshipApiError("forbidden"));
    const html = renderToStaticMarkup(await TeamRosterPage(props()));
    expect(html).toContain("Acesso negado");
    expect(html).not.toContain("Copa das Mulheres");
  });

  it("hides mutations for read-only members while keeping roster data available", async () => {
    detailsMock.mockResolvedValueOnce({
      ...championship,
      membershipRole: "COLLABORATOR",
      effectivePermissions: ["READ_CHAMPIONSHIP"],
    });
    const html = renderToStaticMarkup(await TeamRosterPage(props()));
    expect(html).toContain("Ágata Lima");
    expect(html).toContain("Acesso somente para leitura");
    expect(html).not.toContain("Adicionar atleta");
    expect(html).not.toContain("Transferir");
  });

  it("allows roster administration only from the persisted athlete grant", async () => {
    detailsMock.mockResolvedValueOnce({
      ...championship,
      membershipRole: "COLLABORATOR",
      effectivePermissions: ["READ_CHAMPIONSHIP", "MANAGE_ATHLETES"],
    });
    const html = renderToStaticMarkup(await TeamRosterPage(props()));
    expect(html).toContain("Adicionar atleta");
    expect(html).toContain("Transferir");
  });
});
