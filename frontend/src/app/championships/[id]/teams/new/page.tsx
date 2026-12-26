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

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ categoryId?: string | string[] }>;
};

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export default async function NewTeamPage({ params, searchParams }: PageProps) {
  const access = await getAdminAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "unavailable") return <Unavailable />;
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (
    Array.isArray(query.categoryId) ||
    (query.categoryId && !uuidPattern.test(query.categoryId))
  ) {
    return (
      <AuthenticatedShell pageTitle="Nova equipe" profile={access.profile}>
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Categoria inválida</AlertTitle>
          <AlertDescription>
            Selecione uma categoria deste campeonato.
          </AlertDescription>
        </Alert>
      </AuthenticatedShell>
    );
  }
  try {
    const championship = await fetchChampionshipDetails(id);
    const canManageTeams =
      championship.membershipRole === "OWNER" ||
      championship.effectivePermissions.includes("MANAGE_TEAMS");
    const canManageCategories =
      championship.membershipRole === "OWNER" ||
      championship.effectivePermissions.includes("MANAGE_CATEGORIES");
    if (!canManageTeams) {
      return (
        <AuthenticatedShell pageTitle="Nova equipe" profile={access.profile}>
          <Restricted championshipId={id} />
        </AuthenticatedShell>
      );
    }
    const categories = await fetchAllChampionshipCategories(id);
    if (categories.length === 0) {
      return (
        <AuthenticatedShell pageTitle="Nova equipe" profile={access.profile}>
          <div className="mx-auto max-w-2xl space-y-4">
            <Alert>
              <CircleAlert aria-hidden="true" />
              <AlertTitle>Uma categoria é necessária</AlertTitle>
              <AlertDescription>
                Crie uma categoria antes de cadastrar equipes.
              </AlertDescription>
            </Alert>
            {canManageCategories ? (
              <Link
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                href={`/championships/${encodeURIComponent(id)}/categories/new`}
              >
                Criar categoria
              </Link>
            ) : null}
            <Link
              className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4"
              href={`/championships/${encodeURIComponent(id)}/teams`}
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              Voltar para equipes
            </Link>
          </div>
        </AuthenticatedShell>
      );
    }
    const selectedCategoryId = query.categoryId ?? "";
    if (
      selectedCategoryId &&
      !categories.some((category) => category.id === selectedCategoryId)
    ) {
      return (
        <AuthenticatedShell pageTitle="Nova equipe" profile={access.profile}>
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>Categoria indisponível</AlertTitle>
            <AlertDescription>
              Escolha uma categoria vinculada a este campeonato.
            </AlertDescription>
          </Alert>
        </AuthenticatedShell>
      );
    }
    return (
      <AuthenticatedShell pageTitle="Nova equipe" profile={access.profile}>
        <TeamForm
          categories={categories}
          championshipId={championship.id}
          selectedCategoryId={selectedCategoryId}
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
    return <LoadError championshipId={id} profile={access.profile} />;
  }
}

function Unavailable() {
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

function Restricted({ championshipId }: { championshipId: string }) {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Alert role="status">
        <ShieldAlert aria-hidden="true" />
        <AlertTitle>Acesso somente para leitura</AlertTitle>
        <AlertDescription>
          Somente a proprietária ou uma colaboradora com a permissão Gerenciar
          equipes pode cadastrar equipes.
        </AlertDescription>
      </Alert>
      <Link
        className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
        href={`/championships/${encodeURIComponent(championshipId)}/teams`}
      >
        Voltar para equipes
      </Link>
    </div>
  );
}

function LoadError({
  championshipId,
  profile,
}: {
  championshipId: string;
  profile: { localUserId: string; displayName: string; email: string | null };
}) {
  return (
    <AuthenticatedShell pageTitle="Nova equipe" profile={profile}>
      <div className="mx-auto max-w-2xl space-y-4">
        <Link
          className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4"
          href={`/championships/${encodeURIComponent(championshipId)}/teams`}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Voltar para equipes
        </Link>
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível abrir o cadastro</AlertTitle>
          <AlertDescription>Tente novamente em instantes.</AlertDescription>
        </Alert>
      </div>
    </AuthenticatedShell>
  );
}
