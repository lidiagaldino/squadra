import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { fetchSentChampionshipInvitationPage } from "@/features/collaboration/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import SentInvitationsPage from "./page";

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
  fetchSentChampionshipInvitationPage: vi.fn(),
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
const invitationsMock = vi.mocked(fetchSentChampionshipInvitationPage);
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

describe("sent invitations route", () => {
  beforeEach(() => {
    accessMock.mockResolvedValue({ kind: "authenticated", profile });
    detailsMock.mockReset();
    invitationsMock.mockReset();
    detailsMock.mockResolvedValue(details("OWNER"));
  });

  it("paginates the owner's sent invitations on the server", async () => {
    invitationsMock.mockResolvedValue({ items: [], nextCursor: "next-page" });

    const html = renderToStaticMarkup(
      await SentInvitationsPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({ cursor: "current-page" }),
      }),
    );

    expect(invitationsMock).toHaveBeenCalledWith(id, "current-page", 20);
    expect(html).toContain("Convites pendentes e histórico");
    expect(html).toContain("Nenhum convite enviado");
    expect(html).toContain("Carregar mais convites");
  });

  it("prevents collaborators from listing invitations", async () => {
    detailsMock.mockResolvedValue(details("COLLABORATOR"));

    const html = renderToStaticMarkup(
      await SentInvitationsPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({}),
      }),
    );

    expect(html).toContain("Gestão exclusiva da proprietária");
    expect(invitationsMock).not.toHaveBeenCalled();
  });

  it("redirects unauthenticated visitors without calling protected APIs", async () => {
    accessMock.mockResolvedValue({ kind: "unauthenticated" });

    await expect(
      SentInvitationsPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("redirect:/login");
    expect(detailsMock).not.toHaveBeenCalled();
    expect(invitationsMock).not.toHaveBeenCalled();
  });

  it("does not distinguish inaccessible championships from missing ones", async () => {
    detailsMock.mockRejectedValue(new ChampionshipApiError("not-found"));

    await expect(
      SentInvitationsPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("not-found");
    expect(invitationsMock).not.toHaveBeenCalled();
  });
});
