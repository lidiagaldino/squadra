import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ChampionshipCategory } from "@/features/categories/types";
import type { ChampionshipDetails } from "@/features/championships/types";
import { TeamForm } from "@/features/teams/components/team-form";
import { TeamList } from "@/features/teams/components/team-list";
import type { ChampionshipTeam } from "@/features/teams/types";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

const championshipId = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";
const teamId = "33333333-3333-4333-8333-333333333333";
const category: ChampionshipCategory = {
  id: categoryId,
  championshipId,
  name: "Sub-15",
  teamCount: 1,
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 0,
};
const team: ChampionshipTeam = {
  id: teamId,
  championshipId,
  categoryId,
  name: "Águias FC",
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 2,
};
const championship: ChampionshipDetails = {
  id: championshipId,
  name: "Copa das Mulheres",
  startDate: null,
  endDate: null,
  location: null,
  status: "DRAFT",
  isPublished: false,
  membershipRole: "COLLABORATOR",
  description: null,
  timeZone: "America/Sao_Paulo",
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 1,
  effectivePermissions: ["READ_CHAMPIONSHIP"],
};

describe("team management components", () => {
  it("renders real team/category values for read-only members without mutation controls", () => {
    const html = renderToStaticMarkup(
      <TeamList
        canManageCategories={false}
        canManageTeams={false}
        categories={[category]}
        categoryId={null}
        championship={championship}
        page={{ items: [team], nextCursor: null }}
        query={null}
      />,
    );
    expect(html).toContain("Águias FC");
    expect(html).toContain("Sub-15");
    expect(html).toContain("Acesso somente para leitura");
    expect(html).not.toContain("Nova equipe");
    expect(html).not.toContain("Remover");
    expect(html).not.toContain('href="http://localhost:8081');
  });

  it("renders the create state with category options, required reason and preselection", () => {
    const html = renderToStaticMarkup(
      <TeamForm
        categories={[category]}
        championshipId={championshipId}
        selectedCategoryId={categoryId}
      />,
    );
    expect(html).toContain("Nova equipe");
    expect(html).toContain('name="categoryId"');
    expect(html).toContain(
      'value="22222222-2222-4222-8222-222222222222" selected=""',
    );
    expect(html).toContain('name="justification"');
    expect(html).toContain('required=""');
    expect(html).toContain("2 a 100 caracteres");
  });

  it("renders editing with its category read-only and version precondition", () => {
    const html = renderToStaticMarkup(
      <TeamForm
        categories={[category]}
        championshipId={championshipId}
        team={team}
      />,
    );
    expect(html).toContain("Editar equipe");
    expect(html).toContain('name="version" value="2"');
    expect(html).toContain("Categoria somente leitura");
    expect(html).not.toContain("<select");
  });

  it("renders search, category filtering, empty and paginated states", () => {
    const html = renderToStaticMarkup(
      <TeamList
        canManageCategories
        canManageTeams
        categories={[category]}
        categoryId={categoryId}
        championship={championship}
        page={{ items: [], nextCursor: null }}
        query="Águias"
      />,
    );
    expect(html).toContain("Nenhuma equipe encontrada");
    expect(html).toContain("Filtrar equipes");
    expect(html).toContain("Sub-15");
    expect(html).toContain("Limpar filtros");
    expect(html).toContain("Nova equipe");
  });

  it("requires team permission independently of category permission", () => {
    const categoryOnly = renderToStaticMarkup(
      <TeamList
        canManageCategories
        canManageTeams={false}
        categories={[category]}
        categoryId={null}
        championship={championship}
        page={{ items: [team], nextCursor: "next" }}
        query={null}
      />,
    );
    expect(categoryOnly).toContain("Todas as categorias");
    expect(categoryOnly).toContain("Carregar mais equipes");
    expect(categoryOnly).not.toContain("Nova equipe");
    expect(categoryOnly).not.toContain("Editar");
    expect(categoryOnly).not.toContain("Remover");
  });

  it("renders accessible mobile action menus and desktop team actions", () => {
    const html = renderToStaticMarkup(
      <TeamList
        canManageCategories
        canManageTeams
        categories={[category]}
        categoryId={null}
        championship={championship}
        page={{ items: [team], nextCursor: null }}
        query={null}
      />,
    );
    expect(html).toContain('aria-label="Ações da equipe Águias FC"');
    expect(html).toContain("Editar");
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain(
      "/categories/22222222-2222-4222-8222-222222222222/teams/33333333-3333-4333-8333-333333333333/edit",
    );
  });

  it("explains that a category is required before team registration", () => {
    const noCategories = renderToStaticMarkup(
      <TeamList
        canManageCategories
        canManageTeams
        categories={[]}
        categoryId={null}
        championship={championship}
        page={{ items: [], nextCursor: null }}
        query={null}
      />,
    );
    expect(noCategories).toContain(
      "Cadastre uma categoria antes de registrar equipes neste campeonato.",
    );
    expect(noCategories).toContain("Criar categoria");
    expect(noCategories).not.toContain("Nova equipe");
  });
});
