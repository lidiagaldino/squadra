import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  LockKeyhole,
  ShieldAlert,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { ChampionshipSectionNavigation } from "@/components/championships/championship-section-navigation";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { ChampionshipCategory } from "@/features/categories/types";
import type { ChampionshipDetails } from "@/features/championships/types";
import { TeamRemovalDialog } from "@/features/teams/components/team-removal-dialog";
import { TeamSearchForm } from "@/features/teams/components/team-search-form";
import type { ChampionshipTeamPage } from "@/features/teams/types";

export function TeamList({
  championship,
  categories,
  page,
  query,
  categoryId,
  canManageTeams,
  canManageCategories,
}: {
  championship: ChampionshipDetails;
  categories: ChampionshipCategory[];
  page: ChampionshipTeamPage;
  query: string | null;
  categoryId: string | null;
  canManageTeams: boolean;
  canManageCategories: boolean;
}) {
  const base = `/championships/${encodeURIComponent(championship.id)}/teams`;
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (categoryId) params.set("categoryId", categoryId);
  if (page.nextCursor) params.set("cursor", page.nextCursor);
  const nextHref = page.nextCursor ? `${base}?${params.toString()}` : null;
  const categoryNames = new Map(
    categories.map((category) => [category.id, category.name]),
  );
  const createHref = categoryId
    ? `${base}/new?categoryId=${encodeURIComponent(categoryId)}`
    : `${base}/new`;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 md:space-y-8">
      <Link
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        href="/dashboard"
      >
        <ArrowLeft aria-hidden="true" className="size-5" />
        Voltar para Meus campeonatos
      </Link>

      <section className="flex flex-col gap-4 sm:gap-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="h-6 bg-warning-container px-2.5 text-on-warning-container">
            Rascunho
          </Badge>
          <Badge className="h-6 gap-1.5 bg-surface-container-high px-2.5 text-on-surface">
            <LockKeyhole aria-hidden="true" className="size-3.5" />
            {championship.isPublished ? "Público" : "Privado"}
          </Badge>
          <Badge className="h-6 bg-lime-accent-container px-2.5 text-on-lime-accent-container">
            {championship.membershipRole === "OWNER"
              ? "Proprietária"
              : "Colaboradora"}
          </Badge>
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <h1 className="break-words font-heading text-[26px] leading-8 font-bold tracking-[-0.25px] text-on-surface sm:text-3xl md:text-4xl md:leading-[42px]">
            {championship.name}
          </h1>
          {canManageTeams && categories.length > 0 ? (
            <Link
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:w-fit"
              href={createHref}
            >
              <UsersRound aria-hidden="true" className="size-4" />
              Nova equipe
            </Link>
          ) : null}
        </div>
      </section>

      <ChampionshipSectionNavigation
        championshipId={championship.id}
        membershipRole={championship.membershipRole}
        active="teams"
      />

      <header className="space-y-2">
        <h2 className="font-heading text-2xl leading-tight font-bold text-on-surface sm:text-3xl">
          Equipes
        </h2>
        <p className="max-w-2xl text-sm leading-6 text-on-surface-variant">
          Equipes inscritas no campeonato e suas respectivas categorias.
        </p>
      </header>

      <TeamSearchForm
        action={base}
        categories={categories}
        categoryId={categoryId}
        query={query}
      />

      {query || categoryId ? (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-on-surface-variant">
          <p role="status">
            {query ? (
              <>
                Resultados para{" "}
                <strong className="break-all text-on-surface">{query}</strong>
              </>
            ) : categoryId ? (
              <>Categoria: {categoryNames.get(categoryId) ?? "selecionada"}</>
            ) : null}
          </p>
          <Link
            className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={base}
          >
            Limpar filtros
          </Link>
        </div>
      ) : null}

      {page.items.length === 0 ? (
        <Card className="flex flex-col items-center gap-4 px-5 py-10 text-center sm:px-8 sm:py-14">
          <div className="flex size-14 items-center justify-center rounded-full bg-lime-accent-container text-on-lime-accent-container">
            <UsersRound aria-hidden="true" className="size-6" />
          </div>
          <div className="max-w-lg space-y-2">
            <h2 className="font-heading text-xl font-bold text-on-surface">
              {query || categoryId
                ? "Nenhuma equipe encontrada"
                : "Nenhuma equipe cadastrada"}
            </h2>
            <p className="text-sm leading-6 text-on-surface-variant">
              {query || categoryId
                ? "Nenhuma equipe corresponde à busca ou ao filtro de categoria selecionado."
                : categories.length === 0
                  ? "Cadastre uma categoria antes de registrar equipes neste campeonato."
                  : "Cadastre a primeira equipe associando-a a uma categoria do campeonato."}
            </p>
          </div>
          {query || categoryId ? (
            <Link
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-outline-variant px-5 text-sm font-semibold hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              href={base}
            >
              Limpar filtros
            </Link>
          ) : canManageTeams && categories.length > 0 ? (
            <Link
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              href={createHref}
            >
              Cadastrar primeira equipe
            </Link>
          ) : categories.length === 0 && canManageCategories ? (
            <Link
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-outline-variant px-5 text-sm font-semibold text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              href={`/championships/${encodeURIComponent(championship.id)}/categories/new`}
            >
              Criar categoria
            </Link>
          ) : null}
        </Card>
      ) : (
        <section aria-label="Lista de equipes">
          <div
            className={`mb-0 hidden bg-surface-container-low px-6 py-4 text-xs font-semibold uppercase tracking-wide text-on-surface-variant lg:grid ${canManageTeams ? "grid-cols-[minmax(0,1.4fr)_minmax(180px,1fr)_auto]" : "grid-cols-2"}`}
          >
            <span>Nome da equipe</span>
            <span>Categoria</span>
            {canManageTeams ? <span className="text-right">Ações</span> : null}
          </div>
          <ul className="divide-y divide-outline-variant rounded-xl border border-outline-variant bg-surface-container-lowest lg:overflow-hidden">
            {page.items.map((team) => {
              const categoryName =
                categoryNames.get(team.categoryId) ?? "Categoria indisponível";
              return (
                <li
                  className={`grid grid-cols-1 gap-3 p-4 sm:p-5 lg:items-center lg:gap-6 lg:rounded-none lg:px-6 lg:py-4 ${canManageTeams ? "lg:grid-cols-[minmax(0,1.4fr)_minmax(180px,1fr)_auto]" : "lg:grid-cols-2"}`}
                  key={team.id}
                >
                  <div className="flex min-w-0 items-center justify-between gap-3">
                    <h3 className="break-words font-heading text-lg leading-6 font-bold text-on-surface lg:text-sm">
                      <Link
                        className="underline-offset-4 hover:text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        href={
                          "/championships/" +
                          encodeURIComponent(championship.id) +
                          "/categories/" +
                          encodeURIComponent(team.categoryId) +
                          "/teams/" +
                          encodeURIComponent(team.id) +
                          "/roster"
                        }
                      >
                        {team.name}
                      </Link>
                    </h3>
                    <Badge className="shrink-0 bg-surface-container-high text-on-surface lg:hidden">
                      {categoryName}
                    </Badge>
                  </div>
                  <div className="hidden lg:block">
                    <span className="sr-only">Categoria: </span>
                    <Badge className="bg-surface-container-high text-on-surface">
                      {categoryName}
                    </Badge>
                  </div>
                  {canManageTeams ? (
                    <TeamRemovalDialog
                      championshipId={championship.id}
                      categoryName={categoryName}
                      editHref={`/championships/${encodeURIComponent(championship.id)}/categories/${encodeURIComponent(team.categoryId)}/teams/${encodeURIComponent(team.id)}/edit`}
                      team={team}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {page.items.length > 0 && page.nextCursor ? (
        <nav
          aria-label="Paginação de equipes"
          className="flex justify-center border-t border-outline-variant pt-5"
        >
          <Link
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-outline-variant px-5 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={nextHref ?? base}
          >
            Carregar mais equipes
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </nav>
      ) : null}

      {!canManageTeams ? (
        <Alert role="status">
          <ShieldAlert aria-hidden="true" />
          <AlertTitle>Acesso somente para leitura</AlertTitle>
          <AlertDescription>
            Você pode consultar equipes, mas não tem a permissão para
            alterá-las.
          </AlertDescription>
        </Alert>
      ) : null}
      {canManageTeams && categories.length === 0 ? (
        <Alert>
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Uma categoria é necessária</AlertTitle>
          <AlertDescription>
            Crie uma categoria antes de cadastrar uma equipe.
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
