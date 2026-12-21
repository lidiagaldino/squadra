import { ArrowLeft, CircleAlert, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { PermissionForm } from "@/features/collaboration/components/permission-form";
import { fetchChampionshipMember } from "@/features/collaboration/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";

type PageProps = { params: Promise<{ id: string; memberUserId: string }> };

export default async function EditCollaboratorPermissionsPage({
  params,
}: PageProps) {
  const access = await getAdminAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "unavailable")
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível abrir as permissões</AlertTitle>
          <AlertDescription>Tente novamente em instantes.</AlertDescription>
        </Alert>
      </main>
    );
  const { id, memberUserId } = await params;
  try {
    const championship = await fetchChampionshipDetails(id);
    if (championship.membershipRole !== "OWNER") {
      return (
        <AuthenticatedShell
          pageTitle="Editar permissões"
          profile={access.profile}
        >
          <div className="mx-auto max-w-2xl">
            <Alert role="status">
              <ShieldAlert aria-hidden="true" />
              <AlertTitle>Acesso restrito</AlertTitle>
              <AlertDescription>
                Somente a proprietária pode alterar permissões de colaboradoras.
              </AlertDescription>
            </Alert>
            <Link
              className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
              href={`/championships/${id}`}
            >
              Voltar ao campeonato
            </Link>
          </div>
        </AuthenticatedShell>
      );
    }
    const result = await fetchChampionshipMember(id, memberUserId);
    return (
      <AuthenticatedShell
        pageTitle="Editar permissões"
        profile={access.profile}
      >
        <PermissionForm championshipId={id} member={result.member} />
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
        pageTitle="Editar permissões"
        profile={access.profile}
      >
        <div className="mx-auto max-w-2xl space-y-4">
          <Link
            className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4"
            href={`/championships/${encodeURIComponent(id)}/collaborators`}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Voltar para organizadoras
          </Link>
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>Não foi possível carregar as permissões</AlertTitle>
            <AlertDescription>
              {error instanceof ChampionshipApiError &&
              error.kind === "forbidden"
                ? "Somente a proprietária pode consultar esta associação."
                : "Tente novamente em instantes."}
            </AlertDescription>
          </Alert>
        </div>
      </AuthenticatedShell>
    );
  }
}
