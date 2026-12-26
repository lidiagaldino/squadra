import { ArrowLeft, CircleAlert, ShieldAlert } from "lucide-react";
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
import { TeamForm } from "@/features/teams/components/team-form";
import { fetchChampionshipTeam } from "@/features/teams/server/api";

type PageProps = {
  params: Promise<{ id: string; categoryId: string; teamId: string }>;
};

export default async function EditTeamPage({ params }: PageProps) {
  const access = await getAdminAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "unavailable") {
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível abrir a edição</AlertTitle>
          <AlertDescription>Tente novamente em instantes.</AlertDescription>
        </Alert>
      </main>
    );
  }

  const { id, categoryId, teamId } = await params;
  try {
    const championship = await fetchChampionshipDetails(id);
    const canManageTeams =
      championship.membershipRole === "OWNER" ||
      championship.effectivePermissions.includes("MANAGE_TEAMS");
    if (!canManageTeams) {
      return (
        <AuthenticatedShell pageTitle="Editar equipe" profile={access.profile}>
          <div className="mx-auto max-w-2xl space-y-4">
            <Alert role="status">
              <ShieldAlert aria-hidden="true" />
              <AlertTitle>Acesso somente para leitura</AlertTitle>
              <AlertDescription>
                Você pode consultar equipes, mas não tem a permissão para
                alterá-las.
              </AlertDescription>
            </Alert>
            <Link
              className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
              href={`/championships/${encodeURIComponent(id)}/teams?categoryId=${encodeURIComponent(categoryId)}`}
            >
              Voltar para equipes
            </Link>
          </div>
        </AuthenticatedShell>
      );
    }

    const [result, categories] = await Promise.all([
      fetchChampionshipTeam(id, categoryId, teamId),
      fetchAllChampionshipCategories(id),
    ]);
    return (
      <AuthenticatedShell pageTitle="Editar equipe" profile={access.profile}>
        <TeamForm
          categories={categories}
          championshipId={championship.id}
          team={result.team}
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
      <AuthenticatedShell pageTitle="Editar equipe" profile={access.profile}>
        <div className="mx-auto max-w-2xl space-y-4">
          <Link
            className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4"
            href={`/championships/${encodeURIComponent(id)}/teams?categoryId=${encodeURIComponent(categoryId)}`}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Voltar para equipes
          </Link>
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>Não foi possível carregar a equipe</AlertTitle>
            <AlertDescription>Tente novamente em instantes.</AlertDescription>
          </Alert>
        </div>
      </AuthenticatedShell>
    );
  }
}
