import { ArrowLeft, CircleAlert } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { CategoryList } from "@/features/categories/components/category-list";
import { fetchChampionshipCategoryPage } from "@/features/categories/server/api";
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

function one(value: SearchValue): string | null {
  return typeof value === "string" ? value : null;
}

function categoryManager(role: string, permissions: string[]) {
  return role === "OWNER" || permissions.includes("MANAGE_CATEGORIES");
}

export default async function ChampionshipCategoriesPage({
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
          <AlertTitle>Não foi possível carregar as categorias</AlertTitle>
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
      <AuthenticatedShell pageTitle="Categorias" profile={access.profile}>
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Busca inválida</AlertTitle>
          <AlertDescription>
            Envie apenas um valor para a busca e para o cursor.
          </AlertDescription>
        </Alert>
      </AuthenticatedShell>
    );
  }
  const query = one(queryParams.q);
  const cursor = one(queryParams.cursor);
  try {
    const championship = await fetchChampionshipDetails(id);
    const page = await fetchChampionshipCategoryPage(id, {
      query,
      cursor,
      limit: 20,
    });
    return (
      <AuthenticatedShell pageTitle="Categorias" profile={access.profile}>
        <CategoryList
          canManage={categoryManager(
            championship.membershipRole,
            championship.effectivePermissions,
          )}
          championshipId={championship.id}
          championshipName={championship.name}
          championshipRole={championship.membershipRole}
          championshipStatus={championship.status}
          isPublished={championship.isPublished}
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
      <AuthenticatedShell pageTitle="Categorias" profile={access.profile}>
        <div className="mx-auto max-w-2xl space-y-5">
          <Link
            className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={`/championships/${encodeURIComponent(id)}`}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Voltar ao campeonato
          </Link>
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>
              {error instanceof ChampionshipApiError &&
              error.kind === "forbidden"
                ? "Acesso negado"
                : error instanceof ChampionshipApiError &&
                    error.kind === "invalid"
                  ? "Busca inválida"
                  : "Não foi possível carregar as categorias"}
            </AlertTitle>
            <AlertDescription>
              {error instanceof ChampionshipApiError &&
              error.kind === "forbidden"
                ? "Sua participação neste campeonato não permite consultar categorias."
                : error instanceof ChampionshipApiError &&
                    error.kind === "invalid"
                  ? "Revise a busca e o cursor da página."
                  : "Tente novamente em instantes."}
            </AlertDescription>
          </Alert>
        </div>
      </AuthenticatedShell>
    );
  }
}
