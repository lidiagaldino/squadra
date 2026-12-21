import { ArrowLeft, CircleAlert } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { fetchChampionshipCategory } from "@/features/categories/server/api";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import { RosterList } from "@/features/rosters/components/roster-list";
import {
  fetchAllChampionshipRosterCount,
  fetchChampionshipRosterPage,
} from "@/features/rosters/server/api";
import { fetchChampionshipTeam } from "@/features/teams/server/api";

type PageProps = {
  params: Promise<{ id: string; categoryId: string; teamId: string }>;
  searchParams: Promise<{ q?: string | string[]; cursor?: string | string[] }>;
};

export default async function TeamRosterPage({
  params,
  searchParams,
}: PageProps) {
  const access = await getAdminAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "unavailable") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-xl items-center px-4 py-10">
        <Alert className="w-full" variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível carregar o elenco</AlertTitle>
          <AlertDescription>
            Sua sessão continua protegida. Tente novamente em instantes.
          </AlertDescription>
        </Alert>
      </main>
    );
  }
  const [{ id, categoryId, teamId }, queryParams] = await Promise.all([
    params,
    searchParams,
  ]);
  if (Array.isArray(queryParams.q) || Array.isArray(queryParams.cursor)) {
    return (
      <AuthenticatedShell pageTitle="Elenco da equipe" profile={access.profile}>
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Busca inválida</AlertTitle>
          <AlertDescription>Revise os filtros do elenco.</AlertDescription>
        </Alert>
      </AuthenticatedShell>
    );
  }
  const query = queryParams.q ?? null;
  const cursor = queryParams.cursor ?? null;
  try {
    const championship = await fetchChampionshipDetails(id);
    const [categoryResult, teamResult, page, activeCount] = await Promise.all([
      fetchChampionshipCategory(id, categoryId),
      fetchChampionshipTeam(id, categoryId, teamId),
      fetchChampionshipRosterPage(id, categoryId, teamId, {
        query,
        cursor,
        limit: 20,
      }),
      fetchAllChampionshipRosterCount(id, categoryId, teamId),
    ]);
    const canManageAthletes =
      championship.membershipRole === "OWNER" ||
      championship.effectivePermissions.includes("MANAGE_ATHLETES");
    return (
      <AuthenticatedShell pageTitle="Elenco da equipe" profile={access.profile}>
        <RosterList
          activeCount={activeCount}
          canManageAthletes={canManageAthletes}
          category={categoryResult.category}
          championship={championship}
          page={page}
          query={query}
          team={teamResult.team}
        />
      </AuthenticatedShell>
    );
  } catch (error) {
    if (
      error instanceof ChampionshipApiError &&
      error.kind === "unauthenticated"
    )
      redirect("/login");
    if (error instanceof ChampionshipApiError && error.kind === "not-found")
      notFound();
    return (
      <AuthenticatedShell pageTitle="Elenco da equipe" profile={access.profile}>
        <div className="mx-auto max-w-2xl space-y-5">
          <Link
            className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            href={`/championships/${encodeURIComponent(id)}/teams`}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Voltar para equipes
          </Link>
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>
              {error instanceof ChampionshipApiError &&
              error.kind === "forbidden"
                ? "Acesso negado"
                : "Não foi possível carregar o elenco"}
            </AlertTitle>
            <AlertDescription>
              {error instanceof ChampionshipApiError &&
              error.kind === "forbidden"
                ? "Sua participação não permite consultar este elenco."
                : "Confira a conexão e tente novamente."}
            </AlertDescription>
          </Alert>
        </div>
      </AuthenticatedShell>
    );
  }
}
