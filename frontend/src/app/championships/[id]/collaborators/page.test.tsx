import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { fetchChampionshipMemberPage } from "@/features/collaboration/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import CollaboratorsPage from "./page";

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
  fetchChampionshipMemberPage: vi.fn(),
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
const membersMock = vi.mocked(fetchChampionshipMemberPage);
const id = "11111111-1111-4111-8111-111111111111";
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

describe("collaborator administration route", () => {
  beforeEach(() => {
    accessMock.mockResolvedValue({ kind: "authenticated", profile });
    detailsMock.mockReset();
    membersMock.mockReset();
  });

  it("loads the membership page from server-side championship-scoped APIs", async () => {
    detailsMock.mockResolvedValue(details("OWNER"));
    membersMock.mockResolvedValue({ items: [], nextCursor: null });

    const html = renderToStaticMarkup(
      await CollaboratorsPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({ cursor: "opaque-cursor" }),
      }),
    );

    expect(detailsMock).toHaveBeenCalledWith(id);
    expect(membersMock).toHaveBeenCalledWith(id, "opaque-cursor", 20);
    expect(html).toContain("Organizadoras");
  });

  it("does not request or reveal the member list to collaborators", async () => {
    detailsMock.mockResolvedValue(details("COLLABORATOR"));

    const html = renderToStaticMarkup(
      await CollaboratorsPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({}),
      }),
    );

    expect(html).toContain("Gestão exclusiva da proprietária");
    expect(html).not.toContain("Convidar organizadora");
    expect(membersMock).not.toHaveBeenCalled();
  });

  it("redirects unauthenticated access before resolving championship data", async () => {
    accessMock.mockResolvedValue({ kind: "unauthenticated" });

    await expect(
      CollaboratorsPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("redirect:/login");
    expect(detailsMock).not.toHaveBeenCalled();
  });

  it("keeps inaccessible championships indistinguishable from missing ones", async () => {
    detailsMock.mockRejectedValue(new ChampionshipApiError("not-found"));

    await expect(
      CollaboratorsPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("not-found");
    expect(membersMock).not.toHaveBeenCalled();
  });
});
