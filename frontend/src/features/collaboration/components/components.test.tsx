import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ChampionshipDetails } from "@/features/championships/types";
import type {
  ChampionshipMember,
  SentChampionshipInvitation,
} from "@/features/collaboration/types";
import { CollaboratorList } from "./collaborator-list";
import { InviteOrganizerForm } from "./invite-organizer-form";
import { PermissionForm } from "./permission-form";
import { RemoveCollaboratorDialog } from "./remove-collaborator-dialog";
import { SentInvitationsList } from "./sent-invitations-list";

vi.mock("@/features/collaboration/server/invitation-actions", () => ({
  inviteOrganizerAction: vi.fn(),
  manageSentInvitationAction: vi.fn(),
  removeCollaboratorAction: vi.fn(),
}));

vi.mock("@/features/collaboration/server/permission-actions", () => ({
  refreshCollaboratorPermissionsAction: vi.fn(),
  updateCollaboratorPermissionsAction: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const championship: ChampionshipDetails = {
  id: "73a5cf2c-cf06-47e1-9f91-a5fdb4a59b04",
  name: "Copa das Organizadoras",
  startDate: null,
  endDate: null,
  location: null,
  status: "DRAFT",
  isPublished: false,
  membershipRole: "OWNER",
  description: null,
  timeZone: "America/Sao_Paulo",
  createdAt: "2026-12-16T12:00:00Z",
  updatedAt: "2026-12-16T12:00:00Z",
  version: 0,
  effectivePermissions: ["READ_CHAMPIONSHIP", "EDIT_CHAMPIONSHIP"],
};

const owner: ChampionshipMember = {
  userId: "7e757c2e-fd08-42a5-810c-6d35c6e1a7cf",
  role: "OWNER",
  permissions: [],
  effectivePermissions: ["READ_CHAMPIONSHIP", "EDIT_CHAMPIONSHIP"],
  createdAt: "2026-12-16T12:00:00Z",
  updatedAt: "2026-12-16T12:00:00Z",
  version: 0,
};

const readOnlyCollaborator: ChampionshipMember = {
  ...owner,
  userId: "a0d3bf1e-88bf-4a4e-9024-8b1a7634f92b",
  role: "COLLABORATOR",
  effectivePermissions: ["READ_CHAMPIONSHIP"],
  version: 3,
};

const profile = {
  localUserId: owner.userId,
  displayName: "Ana Organizadora",
  email: null,
};

function invitation(
  id: string,
  status: SentChampionshipInvitation["status"],
  expiresAt: string,
): SentChampionshipInvitation {
  return {
    id,
    championshipId: championship.id,
    recipientUserId: readOnlyCollaborator.userId,
    status,
    createdAt: "2026-12-16T12:00:00Z",
    expiresAt,
  };
}

describe("organizer collaboration components", () => {
  it("shows the owner-protected empty state and invitation route", () => {
    const html = renderToStaticMarkup(
      <CollaboratorList
        championship={championship}
        page={{ items: [owner], nextCursor: null }}
        profile={profile}
        nextCursor={null}
      />,
    );

    expect(html).toContain("Copa das Organizadoras");
    expect(html).toContain("Nenhuma colaboradora além da proprietária");
    expect(html).toContain("Proprietária protegida");
    expect(html).toContain("Convidar organizadora");
    expect(html).not.toContain("Remover");
  });

  it("renders effective access, owner actions, and an encoded next cursor", () => {
    const html = renderToStaticMarkup(
      <CollaboratorList
        championship={championship}
        page={{ items: [owner, readOnlyCollaborator], nextCursor: "next/page" }}
        profile={profile}
        nextCursor="next/page"
      />,
    );

    expect(html).toContain("Somente visualização");
    expect(html).toContain("Editar permissões");
    expect(html).toContain(
      'href="/championships/73a5cf2c-cf06-47e1-9f91-a5fdb4a59b04/collaborators?cursor=next%2Fpage"',
    );
    expect(html).toContain(readOnlyCollaborator.userId);
  });

  it("validates UUID input and describes the invitation's read-only access", () => {
    const html = renderToStaticMarkup(
      <InviteOrganizerForm championshipId={championship.id} />,
    );

    expect(html).toContain('name="recipientUserId"');
    expect(html).toContain('required=""');
    expect(html).toContain('maxLength="36"');
    expect(html).toContain(
      'pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"',
    );
    expect(html).toContain(
      "O convite concede acesso somente para visualização.",
    );
    expect(html).not.toMatch(/<input[^>]+type="password"/i);
  });

  it("presents independent championship, category and team permissions", () => {
    const html = renderToStaticMarkup(
      <PermissionForm
        championshipId={championship.id}
        member={readOnlyCollaborator}
      />,
    );

    expect(html).toContain(
      "Permissão obrigatória para todas as colaboradoras.",
    );
    expect(html).toContain('name="editChampionship"');
    expect(html).toContain("Editar informações do campeonato");
    expect(html).toContain('name="manageCategories"');
    expect(html).toContain("Gerenciar categorias");
    expect(html).toContain('name="manageTeams"');
    expect(html).toContain("Gerenciar equipes");
    expect(html).toContain('name="manageAthletes"');
    expect(html).toContain("Gerenciar atletas e elencos");
    expect(html).toContain('name="justification"');
    expect(html).toContain('required=""');
    expect(html).toContain("0 / 500");
  });

  it("refuses to configure the protected owner membership", () => {
    const html = renderToStaticMarkup(
      <PermissionForm championshipId={championship.id} member={owner} />,
    );

    expect(html).toContain("Permissões indisponíveis");
    expect(html).toContain("não pode ser configurada como colaboradora");
    expect(html).not.toContain('name="editChampionship"');
  });

  it("requires a justification before rendering the removal confirmation action", () => {
    const html = renderToStaticMarkup(
      <RemoveCollaboratorDialog
        championshipId={championship.id}
        member={readOnlyCollaborator}
      />,
    );

    expect(html).toContain("Remover organizadora?");
    expect(html).toContain("Permissão atual: somente visualização.");
    expect(html).toContain('name="version"');
    expect(html).toContain('name="justification"');
    expect(html).toContain('required=""');
    expect(html).toContain("0 / 500");
  });

  it("renders sent invitation empty, pending, expired and accepted states", () => {
    const empty = renderToStaticMarkup(
      <SentInvitationsList championshipId={championship.id} items={[]} />,
    );
    expect(empty).toContain("Nenhum convite enviado");

    const populated = renderToStaticMarkup(
      <SentInvitationsList
        championshipId={championship.id}
        items={[
          invitation("pending-invitation", "PENDING", "2099-01-01T00:00:00Z"),
          invitation("expired-invitation", "PENDING", "2000-01-01T00:00:00Z"),
          invitation("accepted-invitation", "ACCEPTED", "2099-01-01T00:00:00Z"),
          invitation("cancelled-invitation", "REVOKED", "2099-01-01T00:00:00Z"),
        ]}
      />,
    );
    expect(populated).toContain("Pendente");
    expect(populated).toContain("Expirado");
    expect(populated).toContain("Aceito");
    expect(populated).toContain("Cancelado");
    expect(populated).toContain("A pessoa já participa como colaboradora.");
    expect(populated).toContain("Cancelar convite");
    expect(populated).toContain("Renovar convite");
  });
});
