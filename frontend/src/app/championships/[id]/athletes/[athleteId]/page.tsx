import {
  ArrowLeft,
  CircleAlert,
  LockKeyhole,
  Pencil,
  ShieldAlert,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChampionshipSectionNavigation } from "@/components/championships/championship-section-navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { fetchChampionshipAthlete } from "@/lib/api/athletes";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/lib/api/championships";
import { getAdminAccess } from "@/lib/auth/admin-access";
import { AthleteRemovalDialog } from "../athlete-removal-dialog";

function formatTimestamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(date);
}

export default async function AthleteDetailsPage({
  params,
}: {
  params: Promise<{ id: string; athleteId: string }>;
}) {
  const access = await getAdminAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "unavailable") {
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível abrir os detalhes</AlertTitle>
          <AlertDescription>Tente novamente em instantes.</AlertDescription>
        </Alert>
      </main>
    );
  }
  const { id, athleteId } = await params;
  try {
    const championship = await fetchChampionshipDetails(id);
    const { athlete } = await fetchChampionshipAthlete(id, athleteId);
    const canManageAthletes =
      championship.membershipRole === "OWNER" ||
      championship.effectivePermissions.includes("MANAGE_ATHLETES");
    return (
      <AuthenticatedShell
        pageTitle="Detalhes da atleta"
        profile={access.profile}
      >
        <div className="mx-auto w-full max-w-5xl space-y-6 md:space-y-8">
          <Link
            className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={`/championships/${encodeURIComponent(id)}/athletes`}
          >
            <ArrowLeft aria-hidden="true" className="size-5" />
            Voltar para atletas
          </Link>
          <section className="space-y-4">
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
              {championship.name} · ATLETAS
            </p>
            <h1 className="break-words font-heading text-3xl leading-tight font-bold text-on-surface sm:text-4xl">
              {athlete.fullName}
            </h1>
            <ChampionshipSectionNavigation
              championshipId={championship.id}
              membershipRole={championship.membershipRole}
              active="athletes"
            />
            {canManageAthletes ? (
              <div className="flex flex-col gap-3 sm:flex-row">
                <Link
                  className={`${buttonVariants()} w-full sm:w-fit`}
                  href={`/championships/${encodeURIComponent(id)}/athletes/${encodeURIComponent(athlete.id)}/edit`}
                >
                  <Pencil aria-hidden="true" className="size-4" />
                  Editar cadastro
                </Link>
                <AthleteRemovalDialog championshipId={id} athlete={athlete} />
              </div>
            ) : null}
          </section>

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)] lg:gap-6">
            <Card className="gap-5 p-4 sm:p-6 lg:p-8">
              <h2 className="font-heading text-xl leading-6 font-bold text-on-surface">
                Cadastro no campeonato
              </h2>
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5 border-b border-outline-variant pb-4">
                  <dt className="text-sm font-medium text-on-surface-variant">
                    Nome completo
                  </dt>
                  <dd className="break-words text-sm leading-6 text-on-surface">
                    {athlete.fullName}
                  </dd>
                </div>
                <div className="flex flex-col gap-1.5 border-b border-outline-variant pb-4">
                  <dt className="text-sm font-medium text-on-surface-variant">
                    Identificador do cadastro
                  </dt>
                  <dd className="break-all font-mono text-xs leading-6 text-on-surface">
                    {athlete.id}
                  </dd>
                </div>
                <div className="flex flex-col gap-1.5 border-b border-outline-variant pb-4">
                  <dt className="text-sm font-medium text-on-surface-variant">
                    Criado em
                  </dt>
                  <dd className="text-sm leading-6 text-on-surface">
                    <time dateTime={athlete.createdAt}>
                      {formatTimestamp(athlete.createdAt)}
                    </time>
                  </dd>
                </div>
                <div className="flex flex-col gap-1.5 border-b border-outline-variant pb-4">
                  <dt className="text-sm font-medium text-on-surface-variant">
                    Atualizado em
                  </dt>
                  <dd className="text-sm leading-6 text-on-surface">
                    <time dateTime={athlete.updatedAt}>
                      {formatTimestamp(athlete.updatedAt)}
                    </time>
                  </dd>
                </div>
              </dl>
            </Card>

            <aside className="flex flex-col gap-4">
              <Card className="gap-3 p-4 sm:p-5">
                <div className="flex items-center gap-2">
                  <UserRound
                    aria-hidden="true"
                    className="size-5 text-primary"
                  />
                  <h2 className="font-heading text-lg font-bold text-on-surface">
                    Vínculos atuais
                  </h2>
                </div>
                {athlete.currentAssociations.length === 0 ? (
                  <p className="text-sm leading-6 text-on-surface-variant">
                    Sem vínculo ativo com equipe neste campeonato.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {athlete.currentAssociations.map((association) => (
                      <li
                        className="rounded-md bg-surface-container-low p-3 text-sm"
                        key={`${association.categoryId}:${association.teamId}`}
                      >
                        <Link
                          className="font-semibold underline-offset-4 hover:text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          href={
                            "/championships/" +
                            encodeURIComponent(id) +
                            "/categories/" +
                            encodeURIComponent(association.categoryId) +
                            "/teams/" +
                            encodeURIComponent(association.teamId) +
                            "/roster"
                          }
                        >
                          {association.teamName}
                        </Link>
                        <span className="block text-on-surface-variant">
                          {association.categoryName}
                          {association.shirtNumber === null
                            ? ""
                            : ` · Camisa ${association.shirtNumber}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card className="gap-3 p-4 sm:p-5">
                <div className="flex items-center gap-2">
                  <LockKeyhole
                    aria-hidden="true"
                    className="size-5 text-primary"
                  />
                  <h2 className="font-heading text-lg font-bold text-on-surface">
                    Divulgação pública
                  </h2>
                </div>
                <p className="text-sm leading-6 text-on-surface-variant">
                  {athlete.publicRosterAuthorized
                    ? "Há autorização registrada para uso futuro do nome e dos números de camisa."
                    : "Não há autorização registrada. O cadastro é de uso interno e não é publicado."}
                </p>
              </Card>
            </aside>
          </div>
          {!canManageAthletes ? (
            <Alert role="status">
              <ShieldAlert aria-hidden="true" />
              <AlertTitle>Acesso somente para leitura</AlertTitle>
              <AlertDescription>
                Você pode consultar este cadastro, mas não tem permissão para
                alterar informações de atletas.
              </AlertDescription>
            </Alert>
          ) : null}
        </div>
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
        pageTitle="Detalhes da atleta"
        profile={access.profile}
      >
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível carregar o cadastro</AlertTitle>
          <AlertDescription>
            Confira a conexão e tente novamente.
          </AlertDescription>
        </Alert>
      </AuthenticatedShell>
    );
  }
}
