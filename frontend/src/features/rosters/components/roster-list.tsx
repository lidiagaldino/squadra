import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  LockKeyhole,
  Plus,
  Shirt,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { ChampionshipSectionNavigation } from "@/components/championships/championship-section-navigation";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { ChampionshipCategory } from "@/features/categories/types";
import type { ChampionshipDetails } from "@/features/championships/types";
import { RosterRemovalDialog } from "@/features/rosters/components/roster-removal-dialog";
import type { RosterPage } from "@/features/rosters/types";
import type { ChampionshipTeam } from "@/features/teams/types";

export function RosterList({
  championship,
  category,
  team,
  page,
  activeCount,
  query,
  canManageAthletes,
}: {
  championship: ChampionshipDetails;
  category: ChampionshipCategory;
  team: ChampionshipTeam;
  page: RosterPage;
  activeCount: number;
  query: string | null;
  canManageAthletes: boolean;
}) {
  const base =
    "/championships/" +
    encodeURIComponent(championship.id) +
    "/categories/" +
    encodeURIComponent(category.id) +
    "/teams/" +
    encodeURIComponent(team.id) +
    "/roster";
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (page.nextCursor) params.set("cursor", page.nextCursor);
  const nextHref = page.nextCursor ? `${base}?${params.toString()}` : null;
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 md:space-y-8">
      <Link
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        href={
          "/championships/" +
          encodeURIComponent(championship.id) +
          "/teams?categoryId=" +
          encodeURIComponent(category.id)
        }
      >
        <ArrowLeft aria-hidden="true" className="size-5" />
        Voltar para equipes
      </Link>
      <header className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="h-6 bg-warning-container px-2.5 text-on-warning-container">
            Rascunho
          </Badge>
          <Badge className="h-6 gap-1.5 bg-surface-container-high px-2.5 text-on-surface">
            <LockKeyhole aria-hidden="true" className="size-3.5" />
            Privado
          </Badge>
          <Badge className="h-6 bg-lime-accent-container px-2.5 text-on-lime-accent-container">
            {championship.membershipRole === "OWNER"
              ? "Proprietária"
              : "Colaboradora"}
          </Badge>
        </div>
        <p className="font-mono text-xs tracking-wide text-on-surface-variant">
          {championship.name} · {category.name}
        </p>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <h1 className="break-words font-heading text-3xl leading-tight font-bold text-on-surface sm:text-4xl">
              {team.name}
            </h1>
            <p className="text-sm leading-6 text-on-surface-variant">
              Elenco atual · {activeCount}{" "}
              {activeCount === 1 ? "atleta" : "atletas"}
            </p>
          </div>
          {canManageAthletes ? (
            <Link
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:w-fit"
              href={`${base}/add`}
            >
              <Plus aria-hidden="true" className="size-4" />
              Adicionar atleta
            </Link>
          ) : null}
        </div>
        <ChampionshipSectionNavigation
          championshipId={championship.id}
          membershipRole={championship.membershipRole}
          active="teams"
        />
      </header>
      <section className="space-y-4" aria-labelledby="roster-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="roster-heading"
              className="font-heading text-2xl font-bold text-on-surface"
            >
              Elenco
            </h2>
            <p className="mt-1 text-sm text-on-surface-variant">
              Somente vínculos ativos aparecem neste elenco.
            </p>
          </div>
          <form action={base} className="flex w-full gap-2 sm:w-auto">
            <label className="sr-only" htmlFor="roster-search">
              Buscar atleta no elenco
            </label>
            <input
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-base text-on-surface outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 sm:w-64"
              defaultValue={query ?? ""}
              id="roster-search"
              maxLength={100}
              name="q"
              placeholder="Buscar atleta"
              type="search"
            />
            <button
              className="min-h-11 rounded-lg border border-outline-variant px-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              type="submit"
            >
              Buscar
            </button>
          </form>
        </div>
        {page.items.length === 0 ? (
          <Card className="flex flex-col items-center gap-4 px-5 py-10 text-center sm:px-8 sm:py-14">
            <div className="flex size-14 items-center justify-center rounded-full bg-lime-accent-container text-on-lime-accent-container">
              <UsersRound aria-hidden="true" className="size-6" />
            </div>
            <div className="max-w-lg space-y-2">
              <h3 className="font-heading text-xl font-bold text-on-surface">
                {query
                  ? "Nenhuma atleta encontrada"
                  : "Este elenco ainda está vazio"}
              </h3>
              <p className="text-sm leading-6 text-on-surface-variant">
                {query
                  ? "Tente outro nome ou limpe a busca."
                  : "Adicione uma atleta já cadastrada ou faça o cadastro e a associação juntos."}
              </p>
            </div>
            {query ? (
              <Link
                className="inline-flex min-h-11 items-center rounded-lg border border-outline-variant px-5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                href={base}
              >
                Limpar busca
              </Link>
            ) : canManageAthletes ? (
              <Link
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                href={`${base}/add`}
              >
                <Plus aria-hidden="true" className="size-4" />
                Adicionar primeira atleta
              </Link>
            ) : null}
          </Card>
        ) : (
          <ul
            aria-label="Atletas ativas no elenco"
            className="divide-y divide-outline-variant rounded-xl border border-outline-variant bg-surface-container-lowest lg:overflow-hidden"
          >
            {page.items.map((membership) => (
              <li
                className="grid grid-cols-1 gap-3 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-6 lg:px-6 lg:py-4"
                key={membership.membershipId}
              >
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
                  <Link
                    className="break-words font-heading text-lg font-bold text-on-surface underline-offset-4 hover:text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    href={
                      "/championships/" +
                      encodeURIComponent(championship.id) +
                      "/athletes/" +
                      encodeURIComponent(membership.athleteId)
                    }
                  >
                    {membership.fullName}
                  </Link>
                  <Badge className="gap-1.5 bg-surface-container-high text-on-surface">
                    <Shirt aria-hidden="true" className="size-3.5" />
                    {membership.shirtNumber === null
                      ? "Sem número"
                      : `Camisa ${membership.shirtNumber}`}
                  </Badge>
                </div>
                {canManageAthletes ? (
                  <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                    <Link
                      className="inline-flex min-h-11 items-center justify-center rounded-lg border border-outline-variant px-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      href={
                        base +
                        "/" +
                        encodeURIComponent(membership.membershipId) +
                        "/edit"
                      }
                    >
                      Camisa
                    </Link>
                    <Link
                      className="inline-flex min-h-11 items-center justify-center rounded-lg border border-outline-variant px-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      href={
                        base +
                        "/" +
                        encodeURIComponent(membership.membershipId) +
                        "/transfer"
                      }
                    >
                      Transferir
                    </Link>
                    <RosterRemovalDialog
                      championshipId={championship.id}
                      categoryId={category.id}
                      teamId={team.id}
                      membership={membership}
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {page.items.length > 0 && page.nextCursor ? (
          <nav
            aria-label="Paginação do elenco"
            className="flex justify-center border-t border-outline-variant pt-5"
          >
            <Link
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-outline-variant px-5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              href={nextHref ?? base}
            >
              Carregar mais atletas
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </nav>
        ) : null}
        {!canManageAthletes ? (
          <Alert role="status">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>Acesso somente para leitura</AlertTitle>
            <AlertDescription>
              Você pode consultar o elenco, mas não tem permissão para alterar
              os vínculos.
            </AlertDescription>
          </Alert>
        ) : null}
      </section>
    </div>
  );
}
