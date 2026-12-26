import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ChampionshipAthlete } from "@/features/athletes/types";
import type { ChampionshipCategory } from "@/features/categories/types";
import type { ChampionshipDetails } from "@/features/championships/types";
import {
  AddExistingAthleteForm,
  CreateAndAddAthleteForm,
} from "@/features/rosters/components/roster-add-forms";
import { RosterList } from "@/features/rosters/components/roster-list";
import { RosterMembershipForm } from "@/features/rosters/components/roster-membership-form";
import type { RosterPage } from "@/features/rosters/types";
import type { ChampionshipTeam } from "@/features/teams/types";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const championshipId = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";
const teamId = "33333333-3333-4333-8333-333333333333";
const membershipId = "55555555-5555-4555-8555-555555555555";
const athleteId = "44444444-4444-4444-8444-444444444444";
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
  version: 1,
  effectivePermissions: ["READ_CHAMPIONSHIP"],
};
const category: ChampionshipCategory = {
  id: categoryId,
  championshipId,
  name: "Sub-15",
  teamCount: 2,
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 1,
};
const team: ChampionshipTeam = {
  id: teamId,
  championshipId,
  categoryId,
  name: "Panteras FC",
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 1,
};
const membership = {
  membershipId,
  championshipId,
  categoryId,
  teamId,
  athleteId,
  fullName: "Ágata Lima",
  shirtNumber: 0,
  associatedAt: "2026-12-01T12:00:00Z",
  removedAt: null,
  version: 3,
};
const athlete: ChampionshipAthlete = {
  id: athleteId,
  fullName: "Ágata Lima",
  currentAssociations: [
    {
      categoryId,
      categoryName: "Sub-15",
      teamId,
      teamName: "Panteras FC",
      shirtNumber: 0,
    },
  ],
  championshipId,
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 1,
  publicRosterAuthorized: false,
};

describe("team roster frontend", () => {
  it("shows real active roster count, names and shirt zero with owner controls", () => {
    const page: RosterPage = { items: [membership], nextCursor: null };
    const html = renderToStaticMarkup(
      <RosterList
        championship={championship}
        category={category}
        team={team}
        page={page}
        activeCount={21}
        query={null}
        canManageAthletes
      />,
    );
    expect(html).toContain("Elenco atual · 21 atletas");
    expect(html).toContain("Ágata Lima");
    expect(html).toContain("Camisa 0");
    expect(html).toContain("Transferir");
    expect(html).toContain("Adicionar atleta");
    expect(html).toContain("/roster");
  });

  it("renders an empty read-only roster without mutation controls", () => {
    const html = renderToStaticMarkup(
      <RosterList
        championship={{ ...championship, membershipRole: "COLLABORATOR" }}
        category={category}
        team={team}
        page={{ items: [], nextCursor: null }}
        activeCount={0}
        query={null}
        canManageAthletes={false}
      />,
    );
    expect(html).toContain("Este elenco ainda está vazio");
    expect(html).toContain("Acesso somente para leitura");
    expect(html).not.toContain("Adicionar atleta");
    expect(html).not.toContain("Transferir");
  });

  it("renders same-category transfer with historical membership explanation and version", () => {
    const destination: ChampionshipTeam = {
      ...team,
      id: "66666666-6666-4666-8666-666666666666",
      name: "Estrelas FC",
    };
    const html = renderToStaticMarkup(
      <RosterMembershipForm
        mode="transfer"
        championshipId={championshipId}
        categoryId={categoryId}
        teamId={teamId}
        membership={membership}
        teams={[team, destination]}
      />,
    );
    expect(html).toContain("Estrelas FC");
    expect(html).toContain("vínculo anterior será preservado no histórico");
    expect(html).toContain('name="version" value="3"');
    expect(html).toContain('name="targetTeamId"');
  });

  it("lets an organizer select a championship athlete with current associations", () => {
    const html = renderToStaticMarkup(
      <AddExistingAthleteForm
        championshipId={championshipId}
        categoryId={categoryId}
        teamId={teamId}
        athletes={{ items: [athlete], nextCursor: "opaque-next" }}
        selectedAthlete={null}
      />,
    );
    expect(html).toContain('id="athlete-choice"');
    expect(html).toContain("Ágata Lima · Sub-15: Panteras FC");
    expect(html).toContain("Ver mais atletas");
    expect(html).toContain("Número inteiro de 0 a 99. O número 0 é válido.");
    expect(html).toContain('name="justification"');
  });

  it("shows selected athlete context without duplicating registration", () => {
    const html = renderToStaticMarkup(
      <AddExistingAthleteForm
        championshipId={championshipId}
        categoryId={categoryId}
        teamId={teamId}
        athletes={{ items: [], nextCursor: null }}
        selectedAthlete={athlete}
      />,
    );
    expect(html).toContain("A atleta continua registrada no campeonato");
    expect(html).toContain("Sub-15: Panteras FC · camisa 0");
    expect(html).not.toContain('id="athlete-choice"');
  });

  it("renders atomic create-and-associate fields without collecting extra data", () => {
    const html = renderToStaticMarkup(
      <CreateAndAddAthleteForm
        championshipId={championshipId}
        categoryId={categoryId}
        teamId={teamId}
      />,
    );
    expect(html).toContain("O cadastro e o vínculo serão criados juntos");
    expect(html).toContain('name="confirmEquivalentName" value="false"');
    expect(html).toContain('name="fullName"');
    expect(html).toContain('name="shirtNumber"');
    expect(html).toContain('name="justification"');
    expect(html).not.toContain('name="email"');
    expect(html).not.toContain('name="birthDate"');
  });

  it("renders shirt editing with explicit clear and zero guidance", () => {
    const html = renderToStaticMarkup(
      <RosterMembershipForm
        mode="edit"
        championshipId={championshipId}
        categoryId={categoryId}
        teamId={teamId}
        membership={membership}
        teams={[team]}
      />,
    );
    expect(html).toContain("Editar camisa");
    expect(html).toContain("Deixe vazio para remover o número; 0 é válido.");
    expect(html).toContain('name="originalShirtNumber" value="0"');
    expect(html).toContain("opcional para uma alteração sem efeito");
    expect(html).not.toContain("Equipe de destino");
  });

  it("explains when no same-category transfer destination exists", () => {
    const html = renderToStaticMarkup(
      <RosterMembershipForm
        mode="transfer"
        championshipId={championshipId}
        categoryId={categoryId}
        teamId={teamId}
        membership={membership}
        teams={[team]}
      />,
    );
    expect(html).toContain("Não há outra equipe nesta categoria");
    expect(html).toContain(
      "A atleta continuará em uma única equipe nesta categoria.",
    );
  });
});
