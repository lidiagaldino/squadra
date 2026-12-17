import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChampionshipList } from "@/components/dashboard/championship-list";
import { ReceivedInvitationsPanel } from "@/components/dashboard/received-invitations-panel";
import { fetchChampionshipPage } from "@/lib/api/championships";
import { getAdminAccess } from "@/lib/auth/admin-access";
import DashboardLoading from "./loading";
import DashboardPage from "./page";

vi.mock("@/lib/auth/admin-access", () => ({
  getAdminAccess: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/api/championships", () => ({
  ChampionshipApiError: class ChampionshipApiError extends Error {
    constructor(readonly kind: string) {
      super(kind);
    }
  },
  fetchChampionshipPage: vi.fn(),
}));
vi.mock("@/lib/api/invitations", () => ({
  fetchReceivedInvitationPage: vi.fn(),
}));
vi.mock("@/app/dashboard/invitation-actions", () => ({
  loadReceivedInvitationsAction: vi.fn(),
  retryReceivedInvitationsAction: vi.fn(),
}));

const getAdminAccessMock = vi.mocked(getAdminAccess);
const fetchChampionshipPageMock = vi.mocked(fetchChampionshipPage);
const emptyInvitations = {
  kind: "loaded" as const,
  page: { items: [], nextCursor: null },
};

describe("dashboard loading and error states", () => {
  beforeEach(() => {
    getAdminAccessMock.mockResolvedValue({ kind: "unavailable" });
    fetchChampionshipPageMock.mockReset();
  });

  it("announces dashboard loading accessibly", () => {
    const html = renderToStaticMarkup(<DashboardLoading />);

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('aria-label="Carregando seus campeonatos"');
  });

  it("renders recovery actions without exposing backend error details", async () => {
    const html = renderToStaticMarkup(await DashboardPage());

    expect(html).toContain("Não foi possível carregar sua conta");
    expect(html).toContain('role="alert"');
    expect(html).toContain('href="/dashboard"');
    expect(html).toContain('href="/auth/logout"');
    expect(html).not.toContain("database");
  });

  it("renders the true empty state only when the API returns no items", () => {
    const html = renderToStaticMarkup(
      <ChampionshipList
        invitationsResult={emptyInvitations}
        initialResult={{
          kind: "loaded",
          page: { items: [], nextCursor: null },
        }}
      />,
    );

    expect(html).toContain("Você ainda não tem campeonatos");
    expect(html).not.toContain("disponível em breve");
  });

  it("renders real list values and detail links instead of the empty state", () => {
    const html = renderToStaticMarkup(
      <ChampionshipList
        invitationsResult={emptyInvitations}
        initialResult={{
          kind: "loaded",
          page: {
            items: [
              {
                id: "championship-1",
                name: "Copa de Teste",
                startDate: "2026-04-18",
                endDate: "2026-04-18",
                location: null,
                status: "DRAFT",
                isPublished: false,
                membershipRole: "OWNER",
              },
            ],
            nextCursor: "opaque-next",
          },
        }}
      />,
    );

    expect(html).toContain("Copa de Teste");
    expect(html).toContain("18/04/2026 – 18/04/2026");
    expect(html).toContain("Local a definir");
    expect(html).toContain('href="/championships/championship-1"');
    expect(html).toContain("Carregar mais");
    expect(html).not.toContain("Você ainda não tem campeonatos");
  });

  it("renders a pending invitation from the server data with expiration and read-only access", () => {
    const html = renderToStaticMarkup(
      <ReceivedInvitationsPanel
        initialResult={{
          kind: "loaded",
          page: {
            items: [
              {
                id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
                championshipId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
                championshipName: "Liga da Cidade",
                status: "PENDING",
                createdAt: "2026-12-16T12:00:00Z",
                expiresAt: "2026-12-23T12:00:00Z",
              },
            ],
            nextCursor: "opaque-next",
          },
        }}
      />,
    );

    expect(html).toContain("Convites recebidos");
    expect(html).toContain("Liga da Cidade");
    expect(html).toContain("Pendente");
    expect(html).toContain("Acesso inicial: somente visualização");
    expect(html).toContain("23 de dez. de 2026");
    expect(html).toContain(
      'href="/invitations/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"',
    );
    expect(html).toContain("Carregar mais convites");
  });

  it("renders empty and sanitized invitation error states", () => {
    const emptyHtml = renderToStaticMarkup(
      <ReceivedInvitationsPanel initialResult={emptyInvitations} />,
    );
    expect(emptyHtml).toContain("Nenhum convite recebido");

    const errorHtml = renderToStaticMarkup(
      <ReceivedInvitationsPanel initialResult={{ kind: "unavailable" }} />,
    );
    expect(errorHtml).toContain("Não foi possível carregar os convites");
    expect(errorHtml).toContain("Tentar novamente");
    expect(errorHtml).not.toContain("database");
  });
});
