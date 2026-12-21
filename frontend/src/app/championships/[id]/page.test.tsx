import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchChampionshipDetails } from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import ChampionshipDetailsPage from "./page";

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
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("not-found");
  }),
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`);
  }),
}));

const getAdminAccessMock = vi.mocked(getAdminAccess);
const fetchDetailsMock = vi.mocked(fetchChampionshipDetails);

describe("championship details route", () => {
  beforeEach(() => {
    getAdminAccessMock.mockResolvedValue({
      kind: "authenticated",
      profile: {
        localUserId: "7e757c2e-fd08-42a5-810c-6d35c6e1a7cf",
        displayName: "Organizadora",
        email: null,
      },
    });
    fetchDetailsMock.mockReset();
  });

  it("renders actual details, private draft status and timestamp metadata", async () => {
    fetchDetailsMock.mockResolvedValue({
      id: "11111111-1111-4111-8111-111111111111",
      name: "Copa Sul",
      description: "Torneio regional",
      startDate: "2026-04-18",
      endDate: "2026-05-23",
      location: "Arena Central",
      timeZone: "America/Sao_Paulo",
      status: "DRAFT",
      isPublished: false,
      membershipRole: "OWNER",
      effectivePermissions: ["READ_CHAMPIONSHIP", "EDIT_CHAMPIONSHIP"],
      createdAt: "2026-01-10T12:00:00Z",
      updatedAt: "2026-01-12T14:30:00Z",
      version: 3,
    });

    const html = renderToStaticMarkup(
      await ChampionshipDetailsPage({
        params: Promise.resolve({ id: "11111111-1111-4111-8111-111111111111" }),
      }),
    );

    expect(fetchDetailsMock).toHaveBeenCalledWith(
      "11111111-1111-4111-8111-111111111111",
    );
    expect(html).toContain("Copa Sul");
    expect(html).toContain("Torneio regional");
    expect(html).toContain("Arena Central");
    expect(html).toContain("18/04/2026 – 23/05/2026");
    expect(html).toContain("Rascunho privado");
    expect(html).toContain("Editar informações");
    expect(html).toContain("Gerenciar organizadoras");
    expect(html).toContain("Seções do campeonato");
  });

  it("renders approved fallbacks when optional details are absent", async () => {
    fetchDetailsMock.mockResolvedValue({
      id: "22222222-2222-4222-8222-222222222222",
      name: "Novo torneio",
      description: null,
      startDate: null,
      endDate: null,
      location: null,
      timeZone: "America/Sao_Paulo",
      status: "DRAFT",
      isPublished: false,
      membershipRole: "OWNER",
      effectivePermissions: ["READ_CHAMPIONSHIP", "EDIT_CHAMPIONSHIP"],
      createdAt: "2026-01-10T12:00:00Z",
      updatedAt: "2026-01-10T12:00:00Z",
      version: 0,
    });

    const html = renderToStaticMarkup(
      await ChampionshipDetailsPage({
        params: Promise.resolve({ id: "22222222-2222-4222-8222-222222222222" }),
      }),
    );

    expect(html).toContain("Nenhuma descrição informada.");
    expect(html).toContain("Data a definir");
    expect(html).toContain("Local a definir");
  });

  it("renders collaborators according to effective read-only permissions", async () => {
    fetchDetailsMock.mockResolvedValue({
      id: "33333333-3333-4333-8333-333333333333",
      name: "Liga de Colaboradoras",
      description: null,
      startDate: null,
      endDate: null,
      location: null,
      timeZone: "America/Sao_Paulo",
      status: "DRAFT",
      isPublished: false,
      membershipRole: "COLLABORATOR",
      effectivePermissions: ["READ_CHAMPIONSHIP"],
      createdAt: "2026-01-10T12:00:00Z",
      updatedAt: "2026-01-10T12:00:00Z",
      version: 3,
    });

    const html = renderToStaticMarkup(
      await ChampionshipDetailsPage({
        params: Promise.resolve({ id: "33333333-3333-4333-8333-333333333333" }),
      }),
    );

    expect(html).toContain("Colaboradora");
    expect(html).toContain("Somente visualização");
    expect(html).not.toContain("Editar informações");
    expect(html).not.toContain("Gerenciar organizadoras");
  });

  it("redirects an unauthenticated visitor before requesting private details", async () => {
    getAdminAccessMock.mockResolvedValue({ kind: "unauthenticated" });

    await expect(
      ChampionshipDetailsPage({
        params: Promise.resolve({ id: "11111111-1111-4111-8111-111111111111" }),
      }),
    ).rejects.toThrow("redirect:/login");
    expect(fetchDetailsMock).not.toHaveBeenCalled();
  });
});
