import { ArrowLeft, CircleAlert, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { CategoryForm } from "@/features/categories/components/category-form";
import { fetchChampionshipCategory } from "@/features/categories/server/api";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";

type PageProps = { params: Promise<{ id: string; categoryId: string }> };

export default async function EditCategoryPage({ params }: PageProps) {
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
  const { id, categoryId } = await params;
  try {
    const championship = await fetchChampionshipDetails(id);
    const canManage =
      championship.membershipRole === "OWNER" ||
      championship.effectivePermissions.includes("MANAGE_CATEGORIES");
    if (!canManage) {
      return (
        <AuthenticatedShell
          pageTitle="Editar categoria"
          profile={access.profile}
        >
          <div className="mx-auto max-w-2xl space-y-4">
            <Alert role="status">
              <ShieldAlert aria-hidden="true" />
              <AlertTitle>Acesso somente para leitura</AlertTitle>
              <AlertDescription>
                Você pode consultar esta categoria, mas não tem a permissão para
                alterá-la.
              </AlertDescription>
            </Alert>
            <Link
              className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              href={`/championships/${encodeURIComponent(id)}/categories`}
            >
              Voltar para categorias
            </Link>
          </div>
        </AuthenticatedShell>
      );
    }
    // Resolve category existence and version only after championship-scoped permission is known.
    const result = await fetchChampionshipCategory(id, categoryId);
    return (
      <AuthenticatedShell pageTitle="Editar categoria" profile={access.profile}>
        <CategoryForm
          championshipId={championship.id}
          category={result.category}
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
      <AuthenticatedShell pageTitle="Editar categoria" profile={access.profile}>
        <div className="mx-auto max-w-2xl space-y-4">
          <Link
            className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={`/championships/${encodeURIComponent(id)}/categories`}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Voltar para categorias
          </Link>
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>Não foi possível carregar a categoria</AlertTitle>
            <AlertDescription>
              {error instanceof ChampionshipApiError &&
              error.kind === "forbidden"
                ? "Você não tem permissão para editar categorias."
                : "Tente novamente em instantes."}
            </AlertDescription>
          </Alert>
        </div>
      </AuthenticatedShell>
    );
  }
}
