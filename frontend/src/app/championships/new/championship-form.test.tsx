import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EMPTY_CHAMPIONSHIP_FORM } from "./action-types";
import {
  ChampionshipForm,
  ChampionshipSubmitButton,
  CreationConfirmation,
} from "./championship-form";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/auth0", () => ({
  auth0: { getSession: vi.fn(), getAccessToken: vi.fn() },
}));

const championship = {
  id: "73a5cf2c-cf06-47e1-9f91-a5fdb4a59b04",
  name: "Actual organizer cup",
  description: null,
  startDate: "2026-12-16",
  endDate: "2026-12-16",
  location: null,
  timeZone: "America/Sao_Paulo",
  status: "DRAFT" as const,
  isPublished: false as const,
  createdAt: "2026-12-16T12:00:00Z",
  updatedAt: "2026-12-16T12:00:00Z",
};

describe("championship creation interface", () => {
  it("renders accessible approved fields, optional dates, and duplicate guard", () => {
    const html = renderToStaticMarkup(<ChampionshipForm />);
    expect(html).toContain("Criar campeonato");
    expect(html).toContain('name="name"');
    expect(html).toContain('name="startDate"');
    expect(html).toContain('name="endDate"');
    expect(html).toContain('name="timeZone"');
    expect(html).toContain("rascunho");
    expect(html).toContain('href="/dashboard"');
    expect(html).not.toContain("ownerId");
  });

  it("shows server validation errors accessibly and preserves entered fields", () => {
    const html = renderToStaticMarkup(
      <ChampionshipForm
        initialState={{
          kind: "invalid",
          message: "Revise os campos destacados.",
          errors: { name: "Informe o nome do campeonato." },
          values: { ...EMPTY_CHAMPIONSHIP_FORM, name: "Draft cup" },
        }}
      />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain("Informe o nome do campeonato.");
    expect(html).toContain('value="Draft cup"');
  });

  it("disables duplicate submission while the server action is pending", () => {
    const html = renderToStaticMarkup(<ChampionshipSubmitButton pending />);
    expect(html).toContain('disabled=""');
    expect(html).toContain('role="status"');
    expect(html).toContain("Salvando");
  });

  it("confirms the backend response and links to its newly available detail route", () => {
    const html = renderToStaticMarkup(
      <CreationConfirmation championship={championship} />,
    );
    expect(html).toContain("Campeonato criado com sucesso");
    expect(html).toContain("Actual organizer cup");
    expect(html).toContain("16/12/2026");
    expect(html).toContain("Você já pode consultar e editar este campeonato.");
    expect(html).toContain(
      "/championships/73a5cf2c-cf06-47e1-9f91-a5fdb4a59b04",
    );
    expect(html).toContain("Ver detalhes do campeonato");
  });
});
