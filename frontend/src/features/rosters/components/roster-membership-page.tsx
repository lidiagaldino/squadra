import { ArrowLeft, CircleAlert, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import { RosterMembershipForm } from "@/features/rosters/components/roster-membership-form";
import { fetchRosterMembership } from "@/features/rosters/server/api";
import { fetchAllChampionshipTeams } from "@/features/teams/server/api";

export async function RosterMembershipPage({
  params,
  mode,
}: {
  params: Promise<{
    id: string;
    categoryId: string;
    teamId: string;
    membershipId: string;
  }>;
  mode: "edit" | "transfer";
}) {
  const access = await getAdminAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "unavailable")
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível abrir o vínculo</AlertTitle>
          <AlertDescription>Tente novamente em instantes.</AlertDescription>
        </Alert>
      </main>
    );
  const { id, categoryId, teamId, membershipId } = await params;
  try {
    const championship = await fetchChampionshipDetails(id);
    const canManageAthletes =
      championship.membershipRole === "OWNER" ||
      championship.effectivePermissions.includes("MANAGE_ATHLETES");
    const listHref =
      "/championships/" +
      encodeURIComponent(id) +
      "/categories/" +
      encodeURIComponent(categoryId) +
      "/teams/" +
      encodeURIComponent(teamId) +
      "/roster";
    if (!canManageAthletes)
      return (
        <AuthenticatedShell
          pageTitle={mode === "edit" ? "Editar camisa" : "Transferir atleta"}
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
              href={listHref}
            >
              Voltar ao elenco
            </Link>
          </div>
        </AuthenticatedShell>
      );
    const result = await fetchRosterMembership(
      id,
      categoryId,
      teamId,
      membershipId,
    );
    if (result.membership.removedAt !== null)
      return (
        <AuthenticatedShell
          pageTitle="Vínculo histórico"
          profile={access.profile}
        >
          <div className="mx-auto max-w-2xl space-y-4">
            <Alert>
              <CircleAlert aria-hidden="true" />
              <AlertTitle>Este vínculo está no histórico</AlertTitle>
              <AlertDescription>
                Vínculos encerrados não podem ser reativados ou editados. Para
                reassociar a atleta, crie um novo vínculo pelo fluxo do elenco.
              </AlertDescription>
            </Alert>
            <Link
              className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2"
              href={listHref}
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              Voltar ao elenco
            </Link>
          </div>
        </AuthenticatedShell>
      );
    const teams =
      mode === "transfer"
        ? await fetchAllChampionshipTeams(id, categoryId)
        : [];
    return (
      <AuthenticatedShell
        pageTitle={mode === "edit" ? "Editar camisa" : "Transferir atleta"}
        profile={access.profile}
      >
        <RosterMembershipForm
          categoryId={categoryId}
          championshipId={id}
          membership={result.membership}
          mode={mode}
          teamId={teamId}
          teams={teams}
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
      <AuthenticatedShell
        pageTitle={mode === "edit" ? "Editar camisa" : "Transferir atleta"}
        profile={access.profile}
      >
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>
            {error instanceof ChampionshipApiError && error.kind === "forbidden"
              ? "Acesso negado"
              : "Não foi possível carregar o vínculo"}
          </AlertTitle>
          <AlertDescription>
            {error instanceof ChampionshipApiError && error.kind === "forbidden"
              ? "Sua participação não permite consultar este elenco."
              : "Confira a conexão e tente novamente."}
          </AlertDescription>
        </Alert>
      </AuthenticatedShell>
    );
  }
}
