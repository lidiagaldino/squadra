import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { editFormValues } from "@/features/championships/edit-action-types";
import { ChampionshipEditForm } from "./championship-edit-form";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/championships/server/api", () => ({
  ChampionshipApiError: class ChampionshipApiError extends Error {
    constructor(readonly kind: string) {
      super(kind);
    }
  },
  updateChampionshipDetails: vi.fn(),
}));

const championship = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "European Cup",
  description: "Local tournament",
  startDate: "2026-04-18",
  endDate: "2026-04-18",
  location: "Arena",
  timeZone: "Europe/Paris",
  status: "DRAFT" as const,
  isPublished: false as const,
  membershipRole: "OWNER" as const,
  effectivePermissions: ["READ_CHAMPIONSHIP", "EDIT_CHAMPIONSHIP"] as [
    "READ_CHAMPIONSHIP",
    "EDIT_CHAMPIONSHIP",
  ],
  createdAt: "2026-01-10T12:00:00Z",
  updatedAt: "2026-01-10T12:00:00Z",
  version: 2,
};

describe("championship edit form", () => {
  it("initializes approved editable fields from the server response", () => {
    const html = renderToStaticMarkup(
      <ChampionshipEditForm championship={championship} />,
    );

    expect(html).toContain('value="European Cup"');
    expect(html).toContain('value="2026-04-18"');
    expect(html).toContain('value="Arena"');
    expect(html).toContain(
      '<option value="Europe/Paris" selected="">Europe/Paris</option>',
    );
    expect(html).toContain("Salvar alterações");
    expect(html).toContain(`href="/championships/${championship.id}"`);
    expect(html).not.toContain("ownerId");
    expect(html).not.toContain("membership");
  });

  it("keeps entered values and shows conflict without refreshing or overwriting them", () => {
    const values = { ...editFormValues(championship), name: "Unsaved version" };
    const html = renderToStaticMarkup(
      <ChampionshipEditForm
        championship={championship}
        initialState={{
          kind: "conflict",
          message:
            "Este campeonato foi alterado desde a abertura desta página. Seus valores foram mantidos. Volte aos detalhes e abra a edição novamente para revisar a versão atual.",
          errors: {},
          values,
        }}
      />,
    );

    expect(html).toContain("Outra alteração foi salva");
    expect(html).toContain('value="Unsaved version"');
    expect(html).toContain("Seus valores foram mantidos");
    expect(html).toContain("Volte aos detalhes e abra a edição novamente");
  });
});
