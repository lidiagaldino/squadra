import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import { fetchReceivedInvitationById } from "@/features/invitations/server/api";
import InvitationDetailsPage from "./page";

vi.mock("@/features/invitations/server/api", () => ({
  fetchReceivedInvitationById: vi.fn(),
}));
vi.mock("@/features/championships/server/api", () => ({
  ChampionshipApiError: class ChampionshipApiError extends Error {
    constructor(readonly kind: string) {
      super(kind);
    }
  },
}));
vi.mock("@/features/identity/server/admin-access", () => ({
  getAdminAccess: vi.fn(),
}));
vi.mock(
  "@/features/invitations/components/invitation-decision-actions",
  () => ({
    InvitationDecisionActions: () => <div>Invitation actions</div>,
  }),
);
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("not-found");
  }),
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`);
  }),
}));

const fetchInvitationMock = vi.mocked(fetchReceivedInvitationById);
const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const championshipId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function invitation(
  status:
    | "PENDING"
    | "ACCEPTED"
    | "DECLINED"
    | "REVOKED"
    | "REPLACED"
    | "EXPIRED",
) {
  return {
    id,
    championshipId,
    championshipName: "Liga da Cidade",
    status,
    createdAt: "2026-12-16T12:00:00Z",
    expiresAt: "2026-12-23T12:00:00Z",
  };
}

describe("recipient invitation details route", () => {
  beforeEach(() => {
    vi.mocked(getAdminAccess).mockResolvedValue({
      kind: "authenticated",
      profile: {
        localUserId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        displayName: "Organizadora",
        email: null,
      },
    });
    fetchInvitationMock.mockReset();
  });

  it("renders the current pending invitation and read-only acceptance terms", async () => {
    fetchInvitationMock.mockResolvedValue(invitation("PENDING"));

    const html = renderToStaticMarkup(
      await InvitationDetailsPage({
        params: Promise.resolve({ invitationId: id }),
      }),
    );

    expect(fetchInvitationMock).toHaveBeenCalledWith(id);
    expect(html).toContain("Liga da Cidade");
    expect(html).toContain("Expira em 23 de dezembro de 2026");
    expect(html).toContain("Acesso inicial: somente visualização");
    expect(html).toContain("Invitation actions");
  });

  it("shows accepted invitations with access to the championship", async () => {
    fetchInvitationMock.mockResolvedValue(invitation("ACCEPTED"));

    const html = renderToStaticMarkup(
      await InvitationDetailsPage({
        params: Promise.resolve({ invitationId: id }),
      }),
    );

    expect(html).toContain("Convite aceito");
    expect(html).toContain(`href="/championships/${championshipId}"`);
    expect(html).not.toContain("Invitation actions");
  });

  it("explains expired and revoked invitations without showing mutation actions", async () => {
    fetchInvitationMock.mockResolvedValue(invitation("EXPIRED"));
    const expired = renderToStaticMarkup(
      await InvitationDetailsPage({
        params: Promise.resolve({ invitationId: id }),
      }),
    );
    expect(expired).toContain("O prazo deste convite terminou");
    expect(expired).not.toContain("Invitation actions");

    fetchInvitationMock.mockResolvedValue(invitation("REVOKED"));
    const revoked = renderToStaticMarkup(
      await InvitationDetailsPage({
        params: Promise.resolve({ invitationId: id }),
      }),
    );
    expect(revoked).toContain("Este convite foi cancelado pela proprietária");
    expect(revoked).not.toContain("Invitation actions");

    fetchInvitationMock.mockResolvedValue(invitation("DECLINED"));
    const declined = renderToStaticMarkup(
      await InvitationDetailsPage({
        params: Promise.resolve({ invitationId: id }),
      }),
    );
    expect(declined).toContain("Você recusou este convite.");
    expect(declined).not.toContain("Invitation actions");

    fetchInvitationMock.mockResolvedValue(invitation("REPLACED"));
    const replaced = renderToStaticMarkup(
      await InvitationDetailsPage({
        params: Promise.resolve({ invitationId: id }),
      }),
    );
    expect(replaced).toContain("Este convite foi substituído");
    expect(replaced).not.toContain("Invitation actions");
  });

  it("does not expose invitations to unauthenticated users or arbitrary ids", async () => {
    vi.mocked(getAdminAccess).mockResolvedValue({ kind: "unauthenticated" });
    await expect(
      InvitationDetailsPage({ params: Promise.resolve({ invitationId: id }) }),
    ).rejects.toThrow("redirect:/login");
    expect(fetchInvitationMock).not.toHaveBeenCalled();

    vi.mocked(getAdminAccess).mockResolvedValue({
      kind: "authenticated",
      profile: {
        localUserId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        displayName: "Organizadora",
        email: null,
      },
    });
    await expect(
      InvitationDetailsPage({
        params: Promise.resolve({ invitationId: "bad-id" }),
      }),
    ).rejects.toThrow("not-found");
    expect(fetchInvitationMock).not.toHaveBeenCalled();
  });
});
