import { CircleAlert, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { CollaboratorList } from "@/features/collaboration/components/collaborator-list";
import { fetchChampionshipMemberPage } from "@/features/collaboration/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ cursor?: string }>;
};

export default async function CollaboratorsPage({
  params,
  searchParams,
}: PageProps) {
  const access = await getAdminAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "unavailable") {
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível carregar as organizadoras</AlertTitle>
          <AlertDescription>Tente novamente em instantes.</AlertDescription>
        </Alert>
      </main>
    );
  }
  const [{ id }, query] = await Promise.all([params, searchParams]);
  try {
    const championship = await fetchChampionshipDetails(id);
    if (championship.membershipRole !== "OWNER") {
      return (
        <AuthenticatedShell pageTitle="Organizadoras" profile={access.profile}>
          <div className="mx-auto max-w-2xl">
            <Alert role="status">
              <ShieldAlert aria-hidden="true" />
              <AlertTitle>Gestão exclusiva da proprietária</AlertTitle>
              <AlertDescription>
                Você pode consultar este campeonato, mas não pode visualizar ou
                administrar a lista de outras organizadoras.
              </AlertDescription>
            </Alert>
            <Link
              className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
              href={`/championships/${encodeURIComponent(id)}`}
            >
              Voltar ao campeonato
            </Link>
          </div>
        </AuthenticatedShell>
      );
    }
    const page = await fetchChampionshipMemberPage(id, query.cursor, 20);
    return (
      <CollaboratorList
        championship={championship}
        page={page}
        profile={access.profile}
        nextCursor={page.nextCursor}
      />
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
      <AuthenticatedShell pageTitle="Organizadoras" profile={access.profile}>
        <div className="mx-auto max-w-2xl space-y-4">
          <Link
            className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
            href={`/championships/${encodeURIComponent(id)}`}
          >
            Voltar ao campeonato
          </Link>
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>Não foi possível carregar as organizadoras</AlertTitle>
            <AlertDescription>
              {error instanceof ChampionshipApiError &&
              error.kind === "forbidden"
                ? "Somente a proprietária pode consultar essa lista."
                : "Tente novamente em instantes."}
            </AlertDescription>
          </Alert>
        </div>
      </AuthenticatedShell>
    );
  }
}
