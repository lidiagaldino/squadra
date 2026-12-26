import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchChampionshipAthlete,
  fetchChampionshipAthletePage,
} from "@/features/athletes/server/api";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import EditAthletePage from "./[athleteId]/edit/page";
import AthleteDetailsPage from "./[athleteId]/page";
import NewAthletePage from "./new/page";
import AthletesPage from "./page";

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
vi.mock("@/features/athletes/server/api", () => ({
  fetchChampionshipAthlete: vi.fn(),
  fetchChampionshipAthletePage: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: vi.fn(() => {
    throw new Error("not-found");
  }),
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`);
  }),
}));

const id = "11111111-1111-4111-8111-111111111111";
const athleteId = "22222222-2222-4222-8222-222222222222";
const accessMock = vi.mocked(getAdminAccess);
const detailsMock = vi.mocked(fetchChampionshipDetails);
const listMock = vi.mocked(fetchChampionshipAthletePage);
const athleteMock = vi.mocked(fetchChampionshipAthlete);
const profile = {
  localUserId: "33333333-3333-4333-8333-333333333333",
  displayName: "Ana",
  email: null,
};

function championship(
  role: "OWNER" | "COLLABORATOR" = "OWNER",
  permissions: string[] = ["READ_CHAMPIONSHIP"],
) {
  return {
    id,
    name: "Copa das Mulheres",
    startDate: null,
    endDate: null,
    location: null,
    status: "DRAFT" as const,
    isPublished: false as const,
    membershipRole: role,
    description: null,
    timeZone: "America/Sao_Paulo",
    createdAt: "2026-12-01T12:00:00Z",
    updatedAt: "2026-12-01T12:00:00Z",
    version: 0,
    effectivePermissions: permissions as ["READ_CHAMPIONSHIP"],
  };
}

const athlete = {
  id: athleteId,
  championshipId: id,
  fullName: "Ágata Lima",
  currentAssociations: [],
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 2,
  publicRosterAuthorized: false,
};

describe("championship athlete routes", () => {
  beforeEach(() => {
    accessMock.mockResolvedValue({ kind: "authenticated", profile });
    detailsMock.mockReset();
    listMock.mockReset();
    athleteMock.mockReset();
    detailsMock.mockResolvedValue(
      championship("OWNER", ["READ_CHAMPIONSHIP", "MANAGE_ATHLETES"]),
    );
    listMock.mockResolvedValue({ items: [athlete], nextCursor: "next" });
    athleteMock.mockResolvedValue({ athlete, etag: '"2"' });
  });

  it("loads paginated athlete data using server-side championship identity and permissions", async () => {
    const html = renderToStaticMarkup(
      await AthletesPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({ q: "Ágata", cursor: "opaque" }),
      }),
    );
    expect(html).toContain("Ágata Lima");
    expect(html).toContain("Carregar mais atletas");
    expect(listMock).toHaveBeenCalledWith(id, {
      query: "Ágata",
      cursor: "opaque",
      limit: 20,
    });
  });

  it("does not expose create actions to a collaborator without MANAGE_ATHLETES", async () => {
    detailsMock.mockResolvedValue(
      championship("COLLABORATOR", ["READ_CHAMPIONSHIP", "MANAGE_CATEGORIES"]),
    );
    const html = renderToStaticMarkup(
      await AthletesPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(html).toContain("Acesso somente para leitura");
    expect(html).not.toContain("Cadastrar atleta");
  });

  it("rejects repeated query parameters without making data calls", async () => {
    const html = renderToStaticMarkup(
      await AthletesPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({ q: ["one", "two"] }),
      }),
    );
    expect(html).toContain("Busca inválida");
    expect(detailsMock).not.toHaveBeenCalled();
    expect(listMock).not.toHaveBeenCalled();
  });

  it("protects direct create and edit navigation while allowing a permitted edit", async () => {
    detailsMock.mockResolvedValue(
      championship("COLLABORATOR", ["READ_CHAMPIONSHIP", "MANAGE_TEAMS"]),
    );
    const createHtml = renderToStaticMarkup(
      await NewAthletePage({ params: Promise.resolve({ id }) }),
    );
    const editHtml = renderToStaticMarkup(
      await EditAthletePage({ params: Promise.resolve({ id, athleteId }) }),
    );
    expect(createHtml).toContain(
      "Você não tem permissão para cadastrar atletas",
    );
    expect(editHtml).toContain("Você não tem permissão para editar atletas");
    expect(athleteMock).not.toHaveBeenCalled();

    detailsMock.mockResolvedValue(
      championship("COLLABORATOR", ["READ_CHAMPIONSHIP", "MANAGE_ATHLETES"]),
    );
    const allowed = renderToStaticMarkup(
      await EditAthletePage({ params: Promise.resolve({ id, athleteId }) }),
    );
    expect(allowed).toContain("Editar atleta");
    expect(athleteMock).toHaveBeenCalledWith(id, athleteId);
  });

  it("renders read-only details without adding public or roster mutations", async () => {
    detailsMock.mockResolvedValue(
      championship("COLLABORATOR", ["READ_CHAMPIONSHIP"]),
    );
    const html = renderToStaticMarkup(
      await AthleteDetailsPage({ params: Promise.resolve({ id, athleteId }) }),
    );
    expect(html).toContain("Ágata Lima");
    expect(html).toContain("Sem vínculo ativo com equipe");
    expect(html).toContain("não é publicado");
    expect(html).toContain("Acesso somente para leitura");
    expect(html).not.toContain("Editar cadastro");
    expect(html).not.toContain("Excluir atleta?");
  });

  it("redirects unauthenticated route access and preserves inaccessible-resource policy", async () => {
    accessMock.mockResolvedValue({ kind: "unauthenticated" });
    await expect(
      AthletesPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("redirect:/login");
    accessMock.mockResolvedValue({ kind: "authenticated", profile });
    detailsMock.mockRejectedValue(new ChampionshipApiError("not-found"));
    await expect(
      AthleteDetailsPage({ params: Promise.resolve({ id, athleteId }) }),
    ).rejects.toThrow("not-found");
  });
});
