import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import { RosterMembershipPage } from "@/features/rosters/components/roster-membership-page";
import { fetchRosterMembership } from "@/features/rosters/server/api";
import { fetchAllChampionshipTeams } from "@/features/teams/server/api";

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
vi.mock("@/features/rosters/server/api", () => ({
  fetchRosterMembership: vi.fn(),
}));
vi.mock("@/features/teams/server/api", () => ({
  fetchAllChampionshipTeams: vi.fn(),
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
const membership = {
  membershipId,
  championshipId: id,
  categoryId,
  teamId,
  athleteId: "44444444-4444-4444-8444-444444444444",
  fullName: "Ágata Lima",
  shirtNumber: 0,
  associatedAt: "2026-12-01T12:00:00Z",
  removedAt: null,
  version: 3,
};
const teams = [
  {
    id: teamId,
    championshipId: id,
    categoryId,
    name: "Panteras FC",
    createdAt: "2026-12-01T12:00:00Z",
    updatedAt: "2026-12-01T12:00:00Z",
    version: 1,
  },
];
const accessMock = vi.mocked(getAdminAccess);
const championshipMock = vi.mocked(fetchChampionshipDetails);
const membershipMock = vi.mocked(fetchRosterMembership);
const teamsMock = vi.mocked(fetchAllChampionshipTeams);

function props(mode: "edit" | "transfer" = "edit") {
  return {
    mode,
    params: Promise.resolve({ id, categoryId, teamId, membershipId }),
  };
}

describe("roster membership server page", () => {
  beforeEach(() => {
    accessMock
      .mockReset()
      .mockResolvedValue({ kind: "authenticated", profile });
    championshipMock.mockReset().mockResolvedValue(championship);
    membershipMock.mockReset().mockResolvedValue({
      membership,
      etag: '"3"',
    });
    teamsMock.mockReset().mockResolvedValue(teams);
  });

  it("redirects unauthenticated users and reports unavailable sessions", async () => {
    accessMock.mockResolvedValueOnce({ kind: "unauthenticated" });
    await expect(RosterMembershipPage(props())).rejects.toThrow(
      "redirect:/login",
    );

    accessMock.mockResolvedValueOnce({ kind: "unavailable" });
    const html = renderToStaticMarkup(await RosterMembershipPage(props()));
    expect(html).toContain("Não foi possível abrir o vínculo");
    expect(championshipMock).not.toHaveBeenCalled();
  });

  it("hides the membership form when persisted permissions are read-only", async () => {
    championshipMock.mockResolvedValueOnce({
      ...championship,
      membershipRole: "COLLABORATOR",
      effectivePermissions: ["READ_CHAMPIONSHIP"],
    });
    const html = renderToStaticMarkup(await RosterMembershipPage(props()));
    expect(html).toContain("Acesso somente para leitura");
    expect(html).not.toContain('name="shirtNumber"');
    expect(membershipMock).not.toHaveBeenCalled();
  });

  it("does not expose an ended historical membership as editable", async () => {
    membershipMock.mockResolvedValueOnce({
      membership: { ...membership, removedAt: "2026-12-02T12:00:00Z" },
      etag: '"4"',
    });
    const html = renderToStaticMarkup(await RosterMembershipPage(props()));
    expect(html).toContain("Este vínculo está no histórico");
    expect(html).toContain("não podem ser reativados ou editados");
    expect(html).not.toContain('name="shirtNumber"');
    expect(teamsMock).not.toHaveBeenCalled();
  });

  it("loads the versioned membership and same-category teams for transfer", async () => {
    const html = renderToStaticMarkup(
      await RosterMembershipPage(props("transfer")),
    );
    expect(membershipMock).toHaveBeenCalledWith(
      id,
      categoryId,
      teamId,
      membershipId,
    );
    expect(teamsMock).toHaveBeenCalledWith(id, categoryId);
    expect(html).toContain("Transferir atleta");
    expect(html).toContain("Não há outra equipe nesta categoria");
    expect(html).toContain('name="version" value="3"');
  });

  it("maps inaccessible resources, expired sessions and forbidden reads safely", async () => {
    championshipMock.mockRejectedValueOnce(
      new ChampionshipApiError("not-found"),
    );
    await expect(RosterMembershipPage(props())).rejects.toThrow("not-found");

    championshipMock.mockRejectedValueOnce(
      new ChampionshipApiError("unauthenticated"),
    );
    await expect(RosterMembershipPage(props())).rejects.toThrow(
      "redirect:/login",
    );

    membershipMock.mockRejectedValueOnce(new ChampionshipApiError("forbidden"));
    const forbidden = renderToStaticMarkup(await RosterMembershipPage(props()));
    expect(forbidden).toContain("Acesso negado");
    expect(forbidden).not.toContain("Confira a conexão");
  });

  it("shows a sanitized retry message for other backend failures", async () => {
    membershipMock.mockRejectedValueOnce(new Error("private backend detail"));
    const html = renderToStaticMarkup(await RosterMembershipPage(props()));
    expect(html).toContain("Não foi possível carregar o vínculo");
    expect(html).toContain("Confira a conexão e tente novamente.");
    expect(html).not.toContain("private backend detail");
  });
});
