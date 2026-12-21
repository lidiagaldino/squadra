import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { fetchChampionshipMember } from "@/features/collaboration/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import PermissionsPage from "./page";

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
vi.mock("@/features/collaboration/server/api", () => ({
  fetchChampionshipMember: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("not-found");
  }),
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`);
  }),
}));

const accessMock = vi.mocked(getAdminAccess);
const detailsMock = vi.mocked(fetchChampionshipDetails);
const memberMock = vi.mocked(fetchChampionshipMember);
const id = "11111111-1111-4111-8111-111111111111";
const memberUserId = "22222222-2222-4222-8222-222222222222";
const profile = {
  localUserId: "7e757c2e-fd08-42a5-810c-6d35c6e1a7cf",
  displayName: "Ana",
  email: null,
};

function details(role: "OWNER" | "COLLABORATOR") {
  return {
    id,
    name: "Copa Local",
    startDate: null,
    endDate: null,
    location: null,
    status: "DRAFT" as const,
    isPublished: false as const,
    membershipRole: role,
    description: null,
    timeZone: "America/Sao_Paulo",
    createdAt: "2026-12-16T12:00:00Z",
    updatedAt: "2026-12-16T12:00:00Z",
    version: 0,
    effectivePermissions: ["READ_CHAMPIONSHIP"] as ["READ_CHAMPIONSHIP"],
  };
}

describe("collaborator permission route", () => {
  beforeEach(() => {
    accessMock.mockResolvedValue({ kind: "authenticated", profile });
    detailsMock.mockReset();
    memberMock.mockReset();
    detailsMock.mockResolvedValue(details("OWNER"));
    memberMock.mockResolvedValue({
      member: {
        userId: memberUserId,
        role: "COLLABORATOR",
        permissions: [],
        effectivePermissions: ["READ_CHAMPIONSHIP"],
        createdAt: "2026-12-16T12:00:00Z",
        updatedAt: "2026-12-16T12:00:00Z",
        version: 4,
      },
      etag: '"4"',
    });
  });

  it("loads the versioned member for an owner-only permission form", async () => {
    const html = renderToStaticMarkup(
      await PermissionsPage({
        params: Promise.resolve({ id, memberUserId }),
      }),
    );

    expect(detailsMock).toHaveBeenCalledWith(id);
    expect(memberMock).toHaveBeenCalledWith(id, memberUserId);
    expect(html).toContain("Editar permissões");
    expect(html).toContain('value="4"');
  });

  it("does not retrieve membership details for a collaborator", async () => {
    detailsMock.mockResolvedValue(details("COLLABORATOR"));

    const html = renderToStaticMarkup(
      await PermissionsPage({
        params: Promise.resolve({ id, memberUserId }),
      }),
    );

    expect(html).toContain("Acesso restrito");
    expect(memberMock).not.toHaveBeenCalled();
  });

  it("redirects unauthenticated requests before protected reads", async () => {
    accessMock.mockResolvedValue({ kind: "unauthenticated" });

    await expect(
      PermissionsPage({ params: Promise.resolve({ id, memberUserId }) }),
    ).rejects.toThrow("redirect:/login");
    expect(detailsMock).not.toHaveBeenCalled();
    expect(memberMock).not.toHaveBeenCalled();
  });

  it("keeps inaccessible championships indistinguishable from missing ones", async () => {
    detailsMock.mockRejectedValue(new ChampionshipApiError("not-found"));

    await expect(
      PermissionsPage({ params: Promise.resolve({ id, memberUserId }) }),
    ).rejects.toThrow("not-found");
    expect(memberMock).not.toHaveBeenCalled();
  });
});
