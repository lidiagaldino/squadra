import { ArrowLeft, CircleAlert } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { fetchAllChampionshipCategories } from "@/features/categories/server/api";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import { TeamList } from "@/features/teams/components/team-list";
import { fetchChampionshipTeamPage } from "@/features/teams/server/api";

type SearchValue = string | string[] | undefined;
type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    q?: SearchValue;
    categoryId?: SearchValue;
    cursor?: SearchValue;
  }>;
};

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export default async function ChampionshipTeamsPage({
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
          <AlertTitle>Não foi possível carregar as equipes</AlertTitle>
          <AlertDescription>
            Sua sessão continua protegida. Tente novamente em instantes.
          </AlertDescription>
        </Alert>
      </main>
    );
  }

  const [{ id }, queryParams] = await Promise.all([params, searchParams]);
  const query = typeof queryParams.q === "string" ? queryParams.q : null;
  const categoryId =
    typeof queryParams.categoryId === "string" ? queryParams.categoryId : null;
  const cursor =
    typeof queryParams.cursor === "string" ? queryParams.cursor : null;
  if (
    Array.isArray(queryParams.q) ||
    Array.isArray(queryParams.categoryId) ||
    Array.isArray(queryParams.cursor) ||
    (categoryId !== null && !uuidPattern.test(categoryId))
  ) {
    return (
      <AuthenticatedShell pageTitle="Equipes" profile={access.profile}>
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Filtro inválido</AlertTitle>
          <AlertDescription>
            Revise a busca, a categoria e o cursor da página.
          </AlertDescription>
        </Alert>
      </AuthenticatedShell>
    );
  }

  try {
    const championship = await fetchChampionshipDetails(id);
    const [categories, page] = await Promise.all([
      fetchAllChampionshipCategories(id),
      fetchChampionshipTeamPage(id, { categoryId, query, cursor, limit: 20 }),
    ]);
    const canManageTeams =
      championship.membershipRole === "OWNER" ||
      championship.effectivePermissions.includes("MANAGE_TEAMS");
    const canManageCategories =
      championship.membershipRole === "OWNER" ||
      championship.effectivePermissions.includes("MANAGE_CATEGORIES");
    return (
      <AuthenticatedShell pageTitle="Equipes" profile={access.profile}>
        <TeamList
          canManageCategories={canManageCategories}
          canManageTeams={canManageTeams}
          categories={categories}
          categoryId={categoryId}
          championship={championship}
          page={page}
          query={query}
        />
      </AuthenticatedShell>
    );
  } catch (error) {
    if (
      error instanceof ChampionshipApiError &&
      error.kind === "unauthenticated"
    ) {
      redirect("/login");
    }
    if (error instanceof ChampionshipApiError && error.kind === "not-found")
      notFound();
    return (
      <AuthenticatedShell pageTitle="Equipes" profile={access.profile}>
        <div className="mx-auto max-w-2xl space-y-5">
          <Link
            className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={`/championships/${encodeURIComponent(id)}`}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Voltar ao campeonato
          </Link>
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>
              {error instanceof ChampionshipApiError &&
              error.kind === "forbidden"
                ? "Acesso negado"
                : error instanceof ChampionshipApiError &&
                    error.kind === "invalid"
                  ? "Filtro inválido"
                  : "Não foi possível carregar as equipes"}
            </AlertTitle>
            <AlertDescription>
              {error instanceof ChampionshipApiError &&
              error.kind === "forbidden"
                ? "Sua participação não permite consultar as equipes deste campeonato."
                : "Revise os filtros ou tente novamente em instantes."}
            </AlertDescription>
            <Link
              className="mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              href={
                query || categoryId
                  ? `/championships/${encodeURIComponent(id)}/teams`
                  : `/championships/${encodeURIComponent(id)}/teams`
              }
            >
              Tentar novamente
            </Link>
          </Alert>
        </div>
      </AuthenticatedShell>
    );
  }
}
