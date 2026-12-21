import { ArrowLeft, CircleAlert, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { CategoryForm } from "@/features/categories/components/category-form";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";

type PageProps = { params: Promise<{ id: string }> };

export default async function NewCategoryPage({ params }: PageProps) {
  const access = await getAdminAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "unavailable") return <Unavailable />;
  const { id } = await params;
  try {
    const championship = await fetchChampionshipDetails(id);
    const canManage =
      championship.membershipRole === "OWNER" ||
      championship.effectivePermissions.includes("MANAGE_CATEGORIES");
    if (!canManage) {
      return (
        <AuthenticatedShell pageTitle="Nova categoria" profile={access.profile}>
          <Restricted championshipId={id} />
        </AuthenticatedShell>
      );
    }
    return (
      <AuthenticatedShell pageTitle="Nova categoria" profile={access.profile}>
        <CategoryForm championshipId={championship.id} />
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
        <AlertTitle>Não foi possível abrir a criação</AlertTitle>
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
          Você pode consultar categorias, mas somente a proprietária ou uma
          colaboradora com a permissão Gerenciar categorias pode criá-las.
        </AlertDescription>
      </Alert>
      <Link
        className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        href={`/championships/${encodeURIComponent(championshipId)}/categories`}
      >
        Voltar para categorias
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
    <AuthenticatedShell pageTitle="Nova categoria" profile={profile}>
      <div className="mx-auto max-w-2xl space-y-4">
        <Link
          className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4"
          href={`/championships/${encodeURIComponent(championshipId)}/categories`}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Voltar para categorias
        </Link>
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível abrir a criação</AlertTitle>
          <AlertDescription>Tente novamente em instantes.</AlertDescription>
        </Alert>
      </div>
    </AuthenticatedShell>
  );
}
