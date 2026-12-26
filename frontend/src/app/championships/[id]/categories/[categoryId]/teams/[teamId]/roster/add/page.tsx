import { ArrowLeft, CircleAlert, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  fetchChampionshipAthlete,
  fetchChampionshipAthletePage,
} from "@/features/athletes/server/api";
import { fetchChampionshipCategory } from "@/features/categories/server/api";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import {
  AddExistingAthleteForm,
  CreateAndAddAthleteForm,
} from "@/features/rosters/components/roster-add-forms";
import { fetchChampionshipTeam } from "@/features/teams/server/api";

type PageProps = {
  params: Promise<{ id: string; categoryId: string; teamId: string }>;
  searchParams: Promise<{
    q?: string | string[];
    cursor?: string | string[];
    athleteId?: string | string[];
  }>;
};

export default async function AddRosterAthletePage({
  params,
  searchParams,
}: PageProps) {
  const access = await getAdminAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "unavailable")
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível abrir o formulário</AlertTitle>
          <AlertDescription>Tente novamente em instantes.</AlertDescription>
        </Alert>
      </main>
    );
  const [{ id, categoryId, teamId }, search] = await Promise.all([
    params,
    searchParams,
  ]);
  if ([search.q, search.cursor, search.athleteId].some(Array.isArray))
    return (
      <AuthenticatedShell pageTitle="Adicionar atleta" profile={access.profile}>
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Busca inválida</AlertTitle>
          <AlertDescription>Revise a seleção de atleta.</AlertDescription>
        </Alert>
      </AuthenticatedShell>
    );
  const query = typeof search.q === "string" ? search.q : null;
  const cursor = typeof search.cursor === "string" ? search.cursor : null;
  const athleteId =
    typeof search.athleteId === "string" ? search.athleteId : null;
  try {
    const championship = await fetchChampionshipDetails(id);
    const canManageAthletes =
      championship.membershipRole === "OWNER" ||
      championship.effectivePermissions.includes("MANAGE_ATHLETES");
    if (!canManageAthletes)
      return (
        <AuthenticatedShell
          pageTitle="Adicionar atleta"
          profile={access.profile}
        >
          <div className="mx-auto max-w-2xl space-y-4">
            <Alert role="status">
              <ShieldAlert aria-hidden="true" />
              <AlertTitle>Acesso somente para leitura</AlertTitle>
              <AlertDescription>
                Seu vínculo não permite administrar atletas e elencos.
              </AlertDescription>
            </Alert>
            <Link
              className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
              href={
                "/championships/" +
                encodeURIComponent(id) +
                "/categories/" +
                encodeURIComponent(categoryId) +
                "/teams/" +
                encodeURIComponent(teamId) +
                "/roster"
              }
            >
              Voltar ao elenco
            </Link>
          </div>
        </AuthenticatedShell>
      );
    const [categoryResult, teamResult, athletePage, selectedResult] =
      await Promise.all([
        fetchChampionshipCategory(id, categoryId),
        fetchChampionshipTeam(id, categoryId, teamId),
        fetchChampionshipAthletePage(id, { query, cursor, limit: 20 }),
        athleteId
          ? fetchChampionshipAthlete(id, athleteId)
          : Promise.resolve(null),
      ]);
    const base =
      "/championships/" +
      encodeURIComponent(id) +
      "/categories/" +
      encodeURIComponent(categoryId) +
      "/teams/" +
      encodeURIComponent(teamId) +
      "/roster";
    return (
      <AuthenticatedShell
        pageTitle="Adicionar atleta ao elenco"
        profile={access.profile}
      >
        <main className="mx-auto w-full max-w-5xl space-y-6 md:space-y-8">
          <Link
            className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            href={base}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Voltar ao elenco
          </Link>
          <header className="space-y-2">
            <p className="font-mono text-xs tracking-wide text-on-surface-variant">
              {championship.name} · {categoryResult.category.name} ·{" "}
              {teamResult.team.name}
            </p>
            <h1 className="font-heading text-3xl font-bold text-on-surface">
              Adicionar atleta ao elenco
            </h1>
            <p className="max-w-2xl text-sm leading-6 text-on-surface-variant">
              Escolha um cadastro deste campeonato ou cadastre e associe uma
              atleta em uma única operação.
            </p>
          </header>
          <form action={`${base}/add`} className="flex flex-wrap gap-2">
            <label className="sr-only" htmlFor="athlete-search">
              Buscar atleta cadastrada
            </label>
            <input
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-base outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 sm:max-w-md"
              defaultValue={query ?? ""}
              id="athlete-search"
              maxLength={100}
              name="q"
              placeholder="Buscar por nome"
              type="search"
            />
            <button
              className="min-h-11 rounded-lg border border-outline-variant px-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              type="submit"
            >
              Buscar atleta
            </button>
          </form>
          <div className="grid gap-6 lg:grid-cols-2">
            <AddExistingAthleteForm
              athletes={athletePage}
              categoryId={categoryId}
              championshipId={id}
              selectedAthlete={selectedResult?.athlete ?? null}
              teamId={teamId}
            />
            <CreateAndAddAthleteForm
              categoryId={categoryId}
              championshipId={id}
              teamId={teamId}
            />
          </div>
          {athletePage.nextCursor && !selectedResult ? (
            <Link
              className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4"
              href={
                base +
                "/add?" +
                new URLSearchParams({
                  ...(query ? { q: query } : {}),
                  cursor: athletePage.nextCursor,
                })
              }
            >
              Carregar mais cadastros
            </Link>
          ) : null}
        </main>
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
      <AuthenticatedShell pageTitle="Adicionar atleta" profile={access.profile}>
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível carregar os dados</AlertTitle>
          <AlertDescription>
            {error instanceof ChampionshipApiError && error.kind === "forbidden"
              ? "Você não tem acesso a esta equipe."
              : "Confira a conexão e tente novamente."}
          </AlertDescription>
        </Alert>
      </AuthenticatedShell>
    );
  }
}
