import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  LockKeyhole,
  Search,
  ShieldAlert,
  UserRound,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { ChampionshipSectionNavigation } from "@/components/championships/championship-section-navigation";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ChampionshipAthletePage } from "@/features/athletes/types";
import type { ChampionshipDetails } from "@/features/championships/types";
import { AthleteRemovalDialog } from "./athlete-removal-dialog";

export function AthleteList({
  championship,
  page,
  query,
  canManageAthletes,
}: {
  championship: ChampionshipDetails;
  page: ChampionshipAthletePage;
  query: string | null;
  canManageAthletes: boolean;
}) {
  const base = `/championships/${encodeURIComponent(championship.id)}/athletes`;
  const nextParams = new URLSearchParams();
  if (query) nextParams.set("q", query);
  if (page.nextCursor) nextParams.set("cursor", page.nextCursor);
  const nextHref = page.nextCursor ? `${base}?${nextParams.toString()}` : null;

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
          {canManageAthletes ? (
            <Link
              className={`${buttonVariants()} w-full sm:w-fit`}
              href={`${base}/new`}
            >
              <UserRound aria-hidden="true" className="size-4" />
              Cadastrar atleta
            </Link>
          ) : null}
        </div>
      </section>

      <ChampionshipSectionNavigation
        championshipId={championship.id}
        membershipRole={championship.membershipRole}
        active="athletes"
      />

      <header className="space-y-2">
        <h2 className="font-heading text-2xl leading-tight font-bold text-on-surface sm:text-3xl">
          Atletas
        </h2>
        <p className="max-w-2xl text-sm leading-6 text-on-surface-variant">
          Cadastros internos deste campeonato. O registro de uma atleta não
          exige vínculo com uma equipe.
        </p>
      </header>

      <form
        action={base}
        className="flex flex-col gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-3 sm:flex-row sm:items-end sm:p-4"
      >
        <div className="min-w-0 flex-1 space-y-2">
          <label
            className="text-sm font-semibold text-on-surface"
            htmlFor="athlete-search"
          >
            Buscar atleta
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-on-surface-variant"
            />
            <input
              autoComplete="off"
              className="min-h-12 w-full rounded-md border border-border bg-surface-container-lowest pr-3 pl-10 text-base text-on-surface outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
              defaultValue={query ?? ""}
              id="athlete-search"
              maxLength={200}
              name="q"
              placeholder="Nome da atleta"
              type="search"
            />
          </div>
        </div>
        <button
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          type="submit"
        >
          <Search aria-hidden="true" className="size-4" />
          Buscar
        </button>
      </form>

      {query ? (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-on-surface-variant">
          <p role="status">
            Resultados para{" "}
            <strong className="break-all text-on-surface">{query}</strong>
          </p>
          <Link
            className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={base}
          >
            Limpar busca
          </Link>
        </div>
      ) : null}

      {page.items.length === 0 ? (
        <Card className="flex flex-col items-center gap-4 px-5 py-10 text-center sm:px-8 sm:py-14">
          <div className="flex size-14 items-center justify-center rounded-full bg-lime-accent-container text-on-lime-accent-container">
            {query ? (
              <Search aria-hidden="true" className="size-6" />
            ) : (
              <UsersRound aria-hidden="true" className="size-6" />
            )}
          </div>
          <div className="max-w-lg space-y-2">
            <h2 className="font-heading text-xl font-bold text-on-surface">
              {query
                ? "Nenhuma atleta encontrada"
                : "Nenhuma atleta cadastrada"}
            </h2>
            <p className="text-sm leading-6 text-on-surface-variant">
              {query
                ? "Nenhum cadastro corresponde à busca informada."
                : "Os cadastros de atletas deste campeonato aparecerão aqui."}
            </p>
          </div>
          {query ? (
            <Link
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-outline-variant px-5 text-sm font-semibold hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              href={base}
            >
              Limpar busca
            </Link>
          ) : canManageAthletes ? (
            <Link className={`${buttonVariants()} w-fit`} href={`${base}/new`}>
              Cadastrar primeira atleta
            </Link>
          ) : null}
        </Card>
      ) : (
        <section aria-label="Lista de atletas">
          <div
            className={`mb-0 hidden bg-surface-container-low px-6 py-4 text-xs font-semibold uppercase tracking-wide text-on-surface-variant lg:grid ${canManageAthletes ? "grid-cols-[minmax(0,1fr)_auto]" : "grid-cols-1"}`}
          >
            <span>Nome completo</span>
            {canManageAthletes ? (
              <span className="text-right">Ações</span>
            ) : null}
          </div>
          <ul className="divide-y divide-outline-variant rounded-xl border border-outline-variant bg-surface-container-lowest lg:overflow-hidden">
            {page.items.map((athlete) => (
              <li
                className={`grid grid-cols-1 gap-3 p-4 sm:p-5 lg:items-center lg:gap-6 lg:px-6 lg:py-4 ${canManageAthletes ? "lg:grid-cols-[minmax(0,1fr)_auto]" : "lg:grid-cols-1"}`}
                key={athlete.id}
              >
                <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <Link
                    className="break-words font-heading text-lg leading-6 font-bold text-on-surface underline-offset-4 hover:text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:text-base"
                    href={`${base}/${encodeURIComponent(athlete.id)}`}
                  >
                    {athlete.fullName}
                  </Link>
                  <Badge className="w-fit bg-surface-container-high text-on-surface">
                    {athlete.currentAssociations.length
                      ? `${athlete.currentAssociations.length} vínculo(s)`
                      : "Sem equipe vinculada"}
                  </Badge>
                </div>
                {canManageAthletes ? (
                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <Link
                      className="inline-flex min-h-11 items-center justify-center rounded-lg border border-outline-variant px-4 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      href={`${base}/${encodeURIComponent(athlete.id)}/edit`}
                    >
                      Editar
                    </Link>
                    <AthleteRemovalDialog
                      championshipId={championship.id}
                      athlete={athlete}
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      {page.items.length > 0 && page.nextCursor ? (
        <nav
          aria-label="Paginação de atletas"
          className="flex justify-center border-t border-outline-variant pt-5"
        >
          <Link
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-outline-variant px-5 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={nextHref ?? base}
          >
            Carregar mais atletas{" "}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </nav>
      ) : null}

      {!canManageAthletes ? (
        <Alert role="status">
          <ShieldAlert aria-hidden="true" />
          <AlertTitle>Acesso somente para leitura</AlertTitle>
          <AlertDescription>
            Você pode consultar as atletas deste campeonato, mas não tem
            permissão para alterar cadastros.
          </AlertDescription>
        </Alert>
      ) : null}
      {canManageAthletes && page.items.length === 0 && query ? (
        <p className="sr-only">
          <CircleAlert aria-hidden="true" /> A busca não retornou atletas.
        </p>
      ) : null}
    </div>
  );
}
