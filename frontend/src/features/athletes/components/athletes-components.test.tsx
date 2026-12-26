import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type {
  ChampionshipAthlete,
  ChampionshipAthleteListItem,
  ChampionshipAthletePage,
} from "@/features/athletes/types";
import type { ChampionshipDetails } from "@/features/championships/types";
import { AthleteForm } from "./athlete-form";
import { AthleteList } from "./athlete-list";
import { AthleteRemovalDialog } from "./athlete-removal-dialog";
import { PublicAuthorizationPanel } from "./public-authorization-panel";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/features/athletes/server/actions", () => ({
  createAthleteAction: vi.fn(),
  updateAthleteAction: vi.fn(),
  removeAthleteAction: vi.fn(),
  setAthletePublicAuthorizationAction: vi.fn(),
}));

const championshipId = "11111111-1111-4111-8111-111111111111";
const athleteId = "22222222-2222-4222-8222-222222222222";
const championship: ChampionshipDetails = {
  id: championshipId,
  name: "Copa das Mulheres",
  startDate: null,
  endDate: null,
  location: null,
  status: "DRAFT",
  isPublished: false,
  membershipRole: "OWNER",
  description: null,
  timeZone: "America/Sao_Paulo",
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 0,
  effectivePermissions: ["READ_CHAMPIONSHIP"],
};
const listItem: ChampionshipAthleteListItem = {
  id: athleteId,
  fullName: "Ágata Lima",
  currentAssociations: [],
};
const athlete: ChampionshipAthlete = {
  ...listItem,
  championshipId,
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 3,
  publicRosterAuthorized: false,
};

describe("athlete frontend components", () => {
  it("renders real athlete rows, search, cursor pagination and owner actions", () => {
    const page: ChampionshipAthletePage = {
      items: [listItem],
      nextCursor: "next/page",
    };
    const html = renderToStaticMarkup(
      <AthleteList
        canManageAthletes
        championship={championship}
        page={page}
        query="Ágata"
      />,
    );
    expect(html).toContain("Ágata Lima");
    expect(html).toContain('name="q"');
    expect(html).toContain("Carregar mais atletas");
    expect(html).toContain(`href="/championships/${championshipId}/athletes?`);
    expect(html).toContain("Excluir");
    expect(html).toContain("Sem equipe vinculada");
  });

  it("keeps the read-only list free of mutation links and renders empty/search states", () => {
    const populated = renderToStaticMarkup(
      <AthleteList
        canManageAthletes={false}
        championship={{ ...championship, membershipRole: "COLLABORATOR" }}
        page={{ items: [listItem], nextCursor: null }}
        query={null}
      />,
    );
    expect(populated).toContain("Acesso somente para leitura");
    expect(populated).not.toContain("Cadastrar atleta");
    expect(populated).not.toContain("Excluir");

    const empty = renderToStaticMarkup(
      <AthleteList
        canManageAthletes
        championship={championship}
        page={{ items: [], nextCursor: null }}
        query="Noemi"
      />,
    );
    expect(empty).toContain("Nenhuma atleta encontrada");
    expect(empty).toContain("Resultados para");
  });

  it("renders create and edit fields with Unicode guidance and explicit audit reason", () => {
    const createHtml = renderToStaticMarkup(
      <AthleteForm championshipId={championshipId} />,
    );
    expect(createHtml).toContain('id="athlete-full-name"');
    expect(createHtml).toContain("pontos de código Unicode");
    expect(createHtml).toContain('id="athlete-justification"');
    expect(createHtml).toContain("Cadastrar atleta");

    const editHtml = renderToStaticMarkup(
      <AthleteForm athlete={athlete} championshipId={championshipId} />,
    );
    expect(editHtml).toContain("Editar atleta");
    expect(editHtml).toContain("Ágata Lima");
    expect(editHtml).toContain('name="version"');
    expect(editHtml).toContain('name="originalName"');
  });

  it("renders an accessible destructive confirmation with version and required reason", () => {
    const html = renderToStaticMarkup(
      <AthleteRemovalDialog
        athlete={athlete}
        championshipId={championshipId}
      />,
    );
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain("Excluir atleta?");
    expect(html).toContain("excluída permanentemente");
    expect(html).toContain('name="version"');
    expect(html).toContain('name="justification"');
    expect(html).toContain('required=""');
  });

  it("renders default-private status and distinguishes authorization from publication", () => {
    const html = renderToStaticMarkup(
      <PublicAuthorizationPanel
        athlete={athlete}
        canManage
        championshipId={championshipId}
      />,
    );
    expect(html).toContain("O cadastro permanece privado e não é publicado.");
    expect(html).toContain("não publica informações");
    expect(html).toContain("Registrar autorização");
  });

  it("keeps read-only collaborators free of authorization mutation controls", () => {
    const html = renderToStaticMarkup(
      <PublicAuthorizationPanel
        athlete={athlete}
        canManage={false}
        championshipId={championshipId}
      />,
    );
    expect(html).toContain("Não há autorização registrada");
    expect(html).not.toContain("Registrar autorização</button>");
    expect(html).not.toContain("Revogar autorização</button>");
  });
});
