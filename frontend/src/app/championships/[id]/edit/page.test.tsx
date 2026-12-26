import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchChampionshipDetails } from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import EditChampionshipPage from "./page";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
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
const id = "11111111-1111-4111-8111-111111111111";

describe("championship edit route", () => {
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
    fetchDetailsMock.mockResolvedValue({
      id,
      name: "Server loaded cup",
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
      version: 1,
    });
  });

  it("loads existing values server-side before rendering the protected edit form", async () => {
    const html = renderToStaticMarkup(
      await EditChampionshipPage({ params: Promise.resolve({ id }) }),
    );

    expect(fetchDetailsMock).toHaveBeenCalledWith(id);
    expect(html).toContain("Editar campeonato");
    expect(html).toContain("Server loaded cup");
    expect(html).toContain('name="timeZone"');
    expect(html).toContain('option value="America/Sao_Paulo"');
  });

  it("redirects unauthenticated requests before loading championship data", async () => {
    getAdminAccessMock.mockResolvedValue({ kind: "unauthenticated" });

    await expect(
      EditChampionshipPage({ params: Promise.resolve({ id }) }),
    ).rejects.toThrow("redirect:/login");
    expect(fetchDetailsMock).not.toHaveBeenCalled();
  });

  it("keeps direct edit navigation read-only when the backend grants no edit permission", async () => {
    fetchDetailsMock.mockResolvedValue({
      id,
      name: "Collaborator cup",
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
      version: 1,
    });

    const html = renderToStaticMarkup(
      await EditChampionshipPage({ params: Promise.resolve({ id }) }),
    );

    expect(html).toContain("Acesso somente para leitura");
    expect(html).toContain("não tem permissão para editar");
    expect(html).not.toContain('name="timeZone"');
    expect(html).toContain(`href="/championships/${id}"`);
  });
});
