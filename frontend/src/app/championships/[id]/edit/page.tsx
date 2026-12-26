import { ArrowLeft, CircleAlert } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ChampionshipEditForm } from "@/features/championships/components/championship-edit-form";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";

type PageProps = { params: Promise<{ id: string }> };

export default async function EditChampionshipPage({ params }: PageProps) {
  const access = await getAdminAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "unavailable") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-xl items-center px-4 py-10">
        <Alert className="w-full" variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível abrir a edição</AlertTitle>
          <AlertDescription>
            Sua sessão continua protegida. Tente novamente em instantes.
          </AlertDescription>
        </Alert>
      </main>
    );
  }

  const { id } = await params;
  try {
    const championship = await fetchChampionshipDetails(id);
    if (!championship.effectivePermissions.includes("EDIT_CHAMPIONSHIP")) {
      return (
        <AuthenticatedShell
          pageTitle="Editar campeonato"
          profile={access.profile}
        >
          <div className="mx-auto max-w-2xl space-y-5">
            <Link
              className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary"
              href={`/championships/${encodeURIComponent(championship.id)}`}
            >
              <ArrowLeft aria-hidden="true" className="size-5" />
              Voltar para os detalhes
            </Link>
            <Alert role="status">
              <CircleAlert aria-hidden="true" />
              <AlertTitle>Acesso somente para leitura</AlertTitle>
              <AlertDescription>
                Você pode consultar este campeonato, mas não tem permissão para
                editar suas informações.
              </AlertDescription>
            </Alert>
          </div>
        </AuthenticatedShell>
      );
    }
    return (
      <AuthenticatedShell
        pageTitle="Editar campeonato"
        profile={access.profile}
      >
        <ChampionshipEditForm championship={championship} />
      </AuthenticatedShell>
    );
  } catch (error) {
    if (
      error instanceof ChampionshipApiError &&
      error.kind === "unauthenticated"
    ) {
      redirect("/login");
    }
    if (error instanceof ChampionshipApiError && error.kind === "not-found") {
      notFound();
    }
    return (
      <AuthenticatedShell
        pageTitle="Editar campeonato"
        profile={access.profile}
      >
        <div className="space-y-5">
          <Link
            className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary"
            href="/dashboard"
          >
            <ArrowLeft aria-hidden="true" className="size-5" />
            Voltar para Meus campeonatos
          </Link>
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>Não foi possível carregar a edição</AlertTitle>
            <AlertDescription>Tente novamente em instantes.</AlertDescription>
          </Alert>
        </div>
      </AuthenticatedShell>
    );
  }
}
