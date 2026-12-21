import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CategoryForm } from "@/features/categories/components/category-form";
import { CategoryList } from "@/features/categories/components/category-list";
import { CategoryRemovalDialog } from "@/features/categories/components/category-removal-dialog";
import { CategorySearchForm } from "@/features/categories/components/category-search-form";
import type { ChampionshipCategory } from "@/features/categories/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/categories/server/actions", () => ({
  createCategoryAction: vi.fn(),
  updateCategoryAction: vi.fn(),
  removeCategoryAction: vi.fn(),
}));

const championshipId = "11111111-1111-4111-8111-111111111111";
const category: ChampionshipCategory = {
  id: "22222222-2222-4222-8222-222222222222",
  championshipId,
  name: "Sub-15 Feminino",
  teamCount: 0,
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 2,
};

describe("category administration components", () => {
  it("shows real API team counts and management actions for an authorized organizer", () => {
    const html = renderToStaticMarkup(
      <CategoryList
        championshipId={championshipId}
        championshipName="Copa das Mulheres"
        championshipRole="OWNER"
        championshipStatus="DRAFT"
        isPublished={false}
        query={null}
        page={{ items: [category], nextCursor: null }}
        canManage
      />,
    );
    expect(html).toContain("Sub-15 Feminino");
    expect(html).toContain("Copa das Mulheres");
    expect(html).toContain("Rascunho");
    expect(html).toContain("Privado");
    expect(html).toContain("Proprietária");
    expect(html).toContain("0 equipes");
    expect(html).toContain("Nova categoria");
    expect(html).toContain(`/championships/${championshipId}/collaborators`);
    expect(html).toContain("/collaborators/invitations");
    expect(html).toContain("Editar");
    expect(html).toContain("Remover");
    expect(html).toContain("Ver equipes");
    expect(html).toContain(
      `/championships/${championshipId}/teams?categoryId=${category.id}`,
    );
  });

  it("keeps read-only collaborators from seeing mutation actions and renders empty/search states", () => {
    const readOnly = renderToStaticMarkup(
      <CategoryList
        championshipId={championshipId}
        championshipName="Copa das Mulheres"
        championshipRole="COLLABORATOR"
        championshipStatus="DRAFT"
        isPublished={false}
        query={null}
        page={{ items: [category], nextCursor: null }}
        canManage={false}
      />,
    );
    expect(readOnly).toContain("Acesso somente para leitura");
    expect(readOnly).not.toContain("Nova categoria");
    expect(readOnly).not.toContain("Remover");
    expect(readOnly).not.toContain("/collaborators");

    const empty = renderToStaticMarkup(
      <CategoryList
        championshipId={championshipId}
        championshipName="Copa das Mulheres"
        championshipRole="OWNER"
        championshipStatus="DRAFT"
        isPublished={false}
        query="sub-20"
        page={{ items: [], nextCursor: null }}
        canManage
      />,
    );
    expect(empty).toContain("Nenhuma categoria encontrada");
    expect(empty).toContain("Resultados para");
  });

  it("renders accessible create/edit fields and exposes the approved hard-delete confirmation", () => {
    const createHtml = renderToStaticMarkup(
      <CategoryForm championshipId={championshipId} />,
    );
    expect(createHtml).toContain('id="category-name"');
    expect(createHtml).toContain('id="category-justification"');
    expect(createHtml).toContain("2 a 60 caracteres");
    expect(createHtml).toContain("Criar categoria");

    const editHtml = renderToStaticMarkup(
      <CategoryForm championshipId={championshipId} category={category} />,
    );
    expect(editHtml).toContain("Editar categoria");
    expect(editHtml).toContain("Sub-15 Feminino");
    expect(editHtml).toContain("opcional se não houver alteração");

    const removalHtml = renderToStaticMarkup(
      <CategoryRemovalDialog
        championshipId={championshipId}
        category={category}
      />,
    );
    expect(removalHtml).toContain('aria-haspopup="dialog"');
    expect(removalHtml).toContain("Remover categoria?");
    expect(removalHtml).toContain("removida permanentemente");
    expect(removalHtml).toContain('name="justification"');
    expect(removalHtml).toContain('required=""');
  });

  it("renders an accessible literal search field without a browser backend URL", () => {
    const html = renderToStaticMarkup(
      <CategorySearchForm
        action={`/championships/${championshipId}/categories`}
        query="Sub"
      />,
    );
    expect(html).toContain('type="search"');
    expect(html).toContain('name="q"');
    expect(html).toContain("Buscar categorias");
    expect(html).toContain("Sub");
    expect(html).not.toContain(":8081");
  });
});
