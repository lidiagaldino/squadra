import { ArrowLeft, CircleAlert } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AthleteList } from "@/features/athletes/components/athlete-list";
import { fetchChampionshipAthletePage } from "@/features/athletes/server/api";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";

type SearchValue = string | string[] | undefined;
type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: SearchValue; cursor?: SearchValue }>;
};

export default async function ChampionshipAthletesPage({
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
          <AlertTitle>Não foi possível carregar as atletas</AlertTitle>
          <AlertDescription>
            Sua sessão continua protegida. Tente novamente em instantes.
          </AlertDescription>
        </Alert>
      </main>
    );
  }

  const [{ id }, queryParams] = await Promise.all([params, searchParams]);
  if (Array.isArray(queryParams.q) || Array.isArray(queryParams.cursor)) {
    return (
      <AuthenticatedShell pageTitle="Atletas" profile={access.profile}>
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Busca inválida</AlertTitle>
          <AlertDescription>
            Revise o nome informado e tente novamente.
          </AlertDescription>
        </Alert>
      </AuthenticatedShell>
    );
  }
  const query = queryParams.q ?? null;
  const cursor = queryParams.cursor ?? null;
  try {
    const championship = await fetchChampionshipDetails(id);
    const [page] = await Promise.all([
      fetchChampionshipAthletePage(id, { query, cursor, limit: 20 }),
    ]);
    const canManageAthletes =
      championship.membershipRole === "OWNER" ||
      championship.effectivePermissions.includes("MANAGE_ATHLETES");
    return (
      <AuthenticatedShell pageTitle="Atletas" profile={access.profile}>
        <AthleteList
          canManageAthletes={canManageAthletes}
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
    )
      redirect("/login");
    if (error instanceof ChampionshipApiError && error.kind === "not-found")
      notFound();
    return (
      <AuthenticatedShell pageTitle="Atletas" profile={access.profile}>
        <div className="mx-auto max-w-2xl space-y-5">
          <Link
            className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            href="/dashboard"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Voltar para Meus campeonatos
          </Link>
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>
              {error instanceof ChampionshipApiError && error.kind === "invalid"
                ? "Busca inválida"
                : "Não foi possível carregar as atletas"}
            </AlertTitle>
            <AlertDescription>
              {error instanceof ChampionshipApiError && error.kind === "invalid"
                ? "A busca deve conter de 1 a 100 caracteres."
                : "Confira a conexão e tente novamente."}
            </AlertDescription>
          </Alert>
          <Link
            className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            href={`/championships/${encodeURIComponent(id)}/athletes`}
          >
            Tentar novamente
          </Link>
        </div>
      </AuthenticatedShell>
    );
  }
}
