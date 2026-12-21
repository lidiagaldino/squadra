import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import InviteOrganizerPage from "./page";

vi.mock("@/features/identity/server/admin-access", () => ({
  getAdminAccess: vi.fn(),
}));
vi.mock("server-only", () => ({}));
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

const accessMock = vi.mocked(getAdminAccess);
const detailsMock = vi.mocked(fetchChampionshipDetails);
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

describe("invite organizer route", () => {
  beforeEach(() => {
    accessMock.mockResolvedValue({ kind: "authenticated", profile });
    detailsMock.mockReset();
  });

  it("renders the real invitation form only after owner access is confirmed", async () => {
    detailsMock.mockResolvedValue(details("OWNER"));

    const html = renderToStaticMarkup(
      await InviteOrganizerPage({ params: Promise.resolve({ id }) }),
    );

    expect(detailsMock).toHaveBeenCalledWith(id);
    expect(html).toContain("Convidar organizadora");
    expect(html).toContain('name="recipientUserId"');
    expect(html).toContain("somente para visualização");
  });

  it("does not render the invitation form to a collaborator", async () => {
    detailsMock.mockResolvedValue(details("COLLABORATOR"));

    const html = renderToStaticMarkup(
      await InviteOrganizerPage({ params: Promise.resolve({ id }) }),
    );

    expect(html).toContain("Gestão exclusiva da proprietária");
    expect(html).toContain("Somente a proprietária pode convidar");
    expect(html).not.toContain('name="recipientUserId"');
  });

  it("redirects unauthenticated access before fetching championship details", async () => {
    accessMock.mockResolvedValue({ kind: "unauthenticated" });

    await expect(
      InviteOrganizerPage({ params: Promise.resolve({ id }) }),
    ).rejects.toThrow("redirect:/login");
    expect(detailsMock).not.toHaveBeenCalled();
  });

  it("uses the not-found response for inaccessible championships", async () => {
    detailsMock.mockRejectedValue(new ChampionshipApiError("not-found"));

    await expect(
      InviteOrganizerPage({ params: Promise.resolve({ id }) }),
    ).rejects.toThrow("not-found");
  });
});
