import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  FolderPlus,
  LockKeyhole,
  Tag,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { ChampionshipSectionNavigation } from "@/components/championships/championship-section-navigation";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { ChampionshipCategoryPage } from "@/features/categories/types";
import type { ChampionshipDetails } from "@/features/championships/types";
import { CategoryRemovalDialog } from "./category-removal-dialog";
import { CategorySearchForm } from "./category-search-form";

export function CategoryList({
  championshipId,
  championshipName,
  championshipRole,
  championshipStatus,
  isPublished,
  query,
  page,
  canManage,
}: {
  championshipId: string;
  championshipName: string;
  championshipRole: ChampionshipDetails["membershipRole"];
  championshipStatus: ChampionshipDetails["status"];
  isPublished: ChampionshipDetails["isPublished"];
  query: string | null;
  page: ChampionshipCategoryPage;
  canManage: boolean;
}) {
  const base = `/championships/${encodeURIComponent(championshipId)}/categories`;
  const nextHref = page.nextCursor
    ? `${base}?${new URLSearchParams({ ...(query ? { q: query } : {}), cursor: page.nextCursor })}`
    : null;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 md:space-y-8">
      <Link
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        href={`/championships/${encodeURIComponent(championshipId)}`}
      >
        <ArrowLeft aria-hidden="true" className="size-5" />
        Voltar ao campeonato
      </Link>

      <section className="flex flex-col gap-4 sm:gap-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="h-6 bg-warning-container px-2.5 text-on-warning-container">
            {championshipStatus === "DRAFT" ? "Rascunho" : championshipStatus}
          </Badge>
          <Badge className="h-6 gap-1.5 bg-surface-container-high px-2.5 text-on-surface">
            <LockKeyhole aria-hidden="true" className="size-3.5" />
            {isPublished ? "Público" : "Privado"}
          </Badge>
          <Badge className="h-6 bg-lime-accent-container px-2.5 text-on-lime-accent-container">
            {championshipRole === "OWNER" ? "Proprietária" : "Colaboradora"}
          </Badge>
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <h1 className="break-words font-heading text-[26px] leading-8 font-bold tracking-[-0.25px] text-on-surface sm:text-3xl md:text-4xl md:leading-[42px]">
            {championshipName}
          </h1>
          {canManage ? (
            <Link
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:w-fit"
              href={`${base}/new`}
            >
              <FolderPlus aria-hidden="true" className="size-4" />
              Nova categoria
            </Link>
          ) : null}
        </div>
      </section>

      <ChampionshipSectionNavigation
        championshipId={championshipId}
        membershipRole={championshipRole}
        active="categories"
      />

      <header className="space-y-2">
        <h2 className="font-heading text-2xl leading-tight font-bold text-on-surface sm:text-3xl">
          Categorias
        </h2>
        <p className="max-w-2xl text-sm leading-6 text-on-surface-variant">
          Organize as categorias deste campeonato. A lista é ordenada pelo nome.
        </p>
      </header>

      <search className="flex flex-col gap-3 sm:flex-row">
        <CategorySearchForm action={base} query={query} />
        {query ? (
          <Link
            className="inline-flex min-h-12 shrink-0 items-center justify-center px-3 text-sm font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={base}
          >
            Limpar busca
          </Link>
        ) : null}
      </search>

      {query ? (
        <p className="text-sm text-on-surface-variant" role="status">
          Resultados para{" "}
          <strong className="break-all text-on-surface">{query}</strong>
        </p>
      ) : null}

      {page.items.length === 0 ? (
        <Card className="flex flex-col items-center gap-4 px-5 py-10 text-center sm:px-8 sm:py-14">
          <div className="flex size-14 items-center justify-center rounded-full bg-lime-accent-container text-on-lime-accent-container">
            <Tag aria-hidden="true" className="size-6" />
          </div>
          <div className="max-w-lg space-y-2">
            <h2 className="font-heading text-xl font-bold text-on-surface">
              {query
                ? "Nenhuma categoria encontrada"
                : "Este campeonato ainda não tem categorias"}
            </h2>
            <p className="text-sm leading-6 text-on-surface-variant">
              {query
                ? "Tente outro termo de busca ou limpe o filtro."
                : canManage
                  ? "Crie a primeira categoria para organizar as equipes quando o cadastro estiver disponível."
                  : "As categorias adicionadas pela organização aparecerão aqui."}
            </p>
          </div>
          {query ? (
            <Link
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-outline-variant px-5 text-sm font-semibold hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              href={base}
            >
              Limpar busca
            </Link>
          ) : canManage ? (
            <Link
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              href={`${base}/new`}
            >
              <FolderPlus aria-hidden="true" className="size-4" />
              Criar categoria
            </Link>
          ) : null}
        </Card>
      ) : (
        <section aria-label="Lista de categorias">
          <div className="mb-0 hidden grid-cols-[minmax(0,1.2fr)_minmax(160px,1fr)_auto] bg-surface-container-low px-6 py-4 text-xs font-semibold uppercase tracking-wide text-on-surface-variant lg:grid">
            <span>Nome da categoria</span>
            <span>Equipes cadastradas</span>
            <span className="text-right">Ações</span>
          </div>
          <ul className="divide-y divide-outline-variant overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
            {page.items.map((category) => (
              <li
                className="grid grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(160px,1fr)_auto] lg:items-center lg:gap-6 lg:rounded-none lg:px-6 lg:py-4"
                key={category.id}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-lime-accent-container text-on-lime-accent-container lg:hidden">
                    <Tag aria-hidden="true" className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words font-heading text-lg leading-6 font-bold text-on-surface lg:text-sm">
                      {category.name}
                    </h2>
                    <p className="mt-1 text-sm text-on-surface-variant lg:hidden">
                      {category.teamCount}{" "}
                      {category.teamCount === 1 ? "equipe" : "equipes"}
                    </p>
                  </div>
                </div>
                <p className="hidden font-mono text-sm text-on-surface-variant lg:block">
                  {category.teamCount}{" "}
                  {category.teamCount === 1 ? "equipe" : "equipes"}
                </p>
                <div className="flex flex-col gap-2 border-t border-outline-variant pt-3 sm:flex-row sm:justify-end lg:border-0 lg:pt-0">
                  <Link
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-outline-variant px-4 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    href={`/championships/${encodeURIComponent(championshipId)}/teams?categoryId=${encodeURIComponent(category.id)}`}
                  >
                    <UsersRound aria-hidden="true" className="size-4" />
                    Ver equipes
                  </Link>
                  {canManage ? (
                    <>
                      <Link
                        className="inline-flex min-h-11 items-center justify-center rounded-lg border border-outline-variant px-4 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        href={`${base}/${encodeURIComponent(category.id)}/edit`}
                      >
                        Editar
                      </Link>
                      <CategoryRemovalDialog
                        championshipId={championshipId}
                        category={category}
                      />
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {page.items.length > 0 && page.nextCursor ? (
        <nav
          aria-label="Paginação de categorias"
          className="flex justify-center border-t border-outline-variant pt-5"
        >
          <Link
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-outline-variant px-5 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={nextHref ?? base}
          >
            Ver próximas categorias
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </nav>
      ) : null}

      {!canManage ? (
        <Alert role="status">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Acesso somente para leitura</AlertTitle>
          <AlertDescription>
            Você pode consultar as categorias, mas não tem a permissão para
            alterá-las.
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
