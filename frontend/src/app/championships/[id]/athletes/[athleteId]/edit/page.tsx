import { ArrowLeft, CircleAlert, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AthleteForm } from "@/features/athletes/components/athlete-form";
import { fetchChampionshipAthlete } from "@/features/athletes/server/api";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";

export default async function EditAthletePage({
  params,
}: {
  params: Promise<{ id: string; athleteId: string }>;
}) {
  const access = await getAdminAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "unavailable") {
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível abrir o cadastro</AlertTitle>
          <AlertDescription>Tente novamente em instantes.</AlertDescription>
        </Alert>
      </main>
    );
  }
  const { id, athleteId } = await params;
  try {
    const championship = await fetchChampionshipDetails(id);
    const canManageAthletes =
      championship.membershipRole === "OWNER" ||
      championship.effectivePermissions.includes("MANAGE_ATHLETES");
    if (!canManageAthletes) {
      return (
        <AuthenticatedShell pageTitle="Editar atleta" profile={access.profile}>
          <div className="mx-auto max-w-2xl space-y-4">
            <Alert role="status">
              <ShieldAlert aria-hidden="true" />
              <AlertTitle>Acesso somente para leitura</AlertTitle>
              <AlertDescription>
                Você não tem permissão para editar atletas neste campeonato.
              </AlertDescription>
            </Alert>
            <Link
              className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              href={`/championships/${encodeURIComponent(id)}/athletes/${encodeURIComponent(athleteId)}`}
            >
              <ArrowLeft aria-hidden="true" className="mr-2 size-4" />
              Voltar para detalhes
            </Link>
          </div>
        </AuthenticatedShell>
      );
    }
    const { athlete } = await fetchChampionshipAthlete(id, athleteId);
    return (
      <AuthenticatedShell pageTitle="Editar atleta" profile={access.profile}>
        <AthleteForm athlete={athlete} championshipId={id} />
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
      <AuthenticatedShell pageTitle="Editar atleta" profile={access.profile}>
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível carregar o cadastro</AlertTitle>
          <AlertDescription>Tente novamente em instantes.</AlertDescription>
        </Alert>
      </AuthenticatedShell>
    );
  }
}
