import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import LoginPage from "@/app/login/page";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { ChampionshipEmptyState } from "@/features/championships/components/championship-empty-state";

describe("I01.3 authenticated layout and entry screens", () => {
  it("renders current profile details, functional logout, and no future navigation links", () => {
    const html = renderToStaticMarkup(
      <AuthenticatedShell
        profile={{
          localUserId: "7e757c2e-fd08-42a5-810c-6d35c6e1a7cf",
          displayName: "Ana Organizadora",
          email: "ana@example.com",
        }}
      >
        <ChampionshipEmptyState />
      </AuthenticatedShell>,
    );

    expect(html).toContain("Ana Organizadora");
    expect(html).toContain("ana@example.com");
    expect(html).toContain('href="/auth/logout"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('aria-label="Criar novo campeonato"');
    expect(html).toContain('class="sm:hidden">Novo</span>');
    expect(html).not.toContain("Camila Ferreira");
    expect(html).not.toContain('href="#equipes"');
    expect(html).not.toContain('href="#jogos"');
    expect(html).not.toContain('href="#configuracoes"');
  });

  it("enables championship creation without inventing an empty authoritative list", () => {
    const html = renderToStaticMarkup(
      <AuthenticatedShell
        profile={{
          localUserId: "7e757c2e-fd08-42a5-810c-6d35c6e1a7cf",
          displayName: "Organizadora",
          email: null,
        }}
      >
        <ChampionshipEmptyState />
      </AuthenticatedShell>,
    );

    expect(html).toContain("Você ainda não tem campeonatos");
    expect(html).toContain('href="/championships/new"');
    expect(html).not.toContain('disabled=""');
    expect(html).not.toContain("Copa Zona Sul Feminina");
  });

  it("exposes keyboard landmarks, skip navigation, and a native account menu", () => {
    const html = renderToStaticMarkup(
      <AuthenticatedShell
        profile={{
          localUserId: "7e757c2e-fd08-42a5-810c-6d35c6e1a7cf",
          displayName: "Organizadora",
          email: null,
        }}
      >
        <ChampionshipEmptyState />
      </AuthenticatedShell>,
    );

    expect(html).toContain('href="#main-content"');
    expect(html).toContain("Pular para o conteúdo");
    expect(html).toContain("Identificador Squadra");
    expect(html).toContain("7e757c2e-fd08-42a5-810c-6d35c6e1a7cf");
    expect(html).toContain("Copiar identificador");
    expect(html).toContain('aria-label="Navegação móvel"');
    expect(html).toContain('aria-label="Menu principal"');
    expect(html).toContain("<details");
    expect(html).toContain("<summary");
    expect(html).toContain("focus-visible:outline");
  });

  it("routes login, registration, and password recovery to Auth0 without collecting passwords", () => {
    const html = renderToStaticMarkup(LoginPage());

    expect(html).toContain('href="/auth/login"');
    expect(html).toContain('href="/auth/login?screen_hint=signup"');
    expect(html).toContain('href="/auth/login?screen_hint=reset-password"');
    expect(html).not.toMatch(/<input[^>]+type="password"/i);
  });
});
