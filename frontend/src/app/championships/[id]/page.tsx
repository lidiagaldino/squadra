import {
  ArrowLeft,
  CalendarDays,
  CircleAlert,
  Clock3,
  Info,
  LockKeyhole,
  MapPin,
  Pencil,
} from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChampionshipSectionNavigation } from "@/components/championships/championship-section-navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
} from "@/features/championships/server/api";
import type { ChampionshipDetails } from "@/features/championships/types";
import { getAdminAccess } from "@/features/identity/server/admin-access";

type PageProps = { params: Promise<{ id: string }> };

function formatDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, day)),
  );
}

function dateRange(startDate: string | null, endDate: string | null) {
  if (!startDate || !endDate) return "Data a definir";
  if (startDate === endDate) return formatDate(startDate);
  return `${formatDate(startDate)} – ${formatDate(endDate)}`;
}

function formatTimestamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(date);
}

export default async function ChampionshipDetailsPage({ params }: PageProps) {
  const access = await getAdminAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "unavailable") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-xl items-center px-4 py-10">
        <Alert className="w-full" variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível abrir os detalhes</AlertTitle>
          <AlertDescription>
            Sua sessão continua protegida. Tente novamente em instantes.
          </AlertDescription>
        </Alert>
      </main>
    );
  }

  const { id } = await params;
  let details: ChampionshipDetails;
  try {
    details = await fetchChampionshipDetails(id);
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
      <AuthenticatedShell pageTitle="Detalhes" profile={access.profile}>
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
            <AlertTitle>Não foi possível carregar os detalhes</AlertTitle>
            <AlertDescription>Tente novamente em instantes.</AlertDescription>
          </Alert>
        </div>
      </AuthenticatedShell>
    );
  }

  const canEdit = details.effectivePermissions.includes("EDIT_CHAMPIONSHIP");
  const membershipLabel =
    details.membershipRole === "OWNER" ? "Organizadora" : "Colaboradora";

  return (
    <AuthenticatedShell pageTitle="Detalhes" profile={access.profile}>
      <div className="flex flex-col gap-6 md:gap-8">
        <Link
          className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary"
          href="/dashboard"
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
          Voltar para Meus campeonatos
        </Link>

        <section className="flex flex-col gap-4 sm:gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="h-6 bg-warning-container px-2.5 text-on-warning-container">
              {details.status === "DRAFT" ? "Rascunho" : details.status}
            </Badge>
            <Badge className="h-6 gap-1.5 bg-surface-container-high px-2.5 text-on-surface">
              <LockKeyhole aria-hidden="true" className="size-3.5" />
              {details.isPublished ? "Público" : "Privado"}
            </Badge>
            <Badge className="h-6 bg-lime-accent-container px-2.5 text-on-lime-accent-container">
              {membershipLabel}
            </Badge>
          </div>
          <h1 className="break-words font-heading text-[26px] leading-8 font-bold tracking-[-0.25px] text-on-surface sm:text-3xl md:text-4xl md:leading-[42px]">
            {details.name}
          </h1>
          <ChampionshipSectionNavigation
            championshipId={details.id}
            membershipRole={details.membershipRole}
            active="details"
          />
          {canEdit ? (
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                className={`${buttonVariants()} w-full sm:w-fit`}
                href={`/championships/${encodeURIComponent(details.id)}/edit`}
              >
                <Pencil aria-hidden="true" className="size-4" />
                Editar informações
              </Link>
              {details.membershipRole === "OWNER" ? (
                <Link
                  className={`${buttonVariants({ variant: "outline" })} w-full sm:w-fit`}
                  href={`/championships/${encodeURIComponent(details.id)}/collaborators`}
                >
                  Gerenciar organizadoras
                </Link>
              ) : null}
            </div>
          ) : null}
        </section>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)] lg:gap-6">
          <Card className="gap-5 p-4 sm:p-6 lg:p-8">
            <h2 className="font-heading text-xl leading-6 font-bold text-on-surface">
              Informações gerais
            </h2>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
              <div className="flex flex-col gap-1.5 border-b border-outline-variant pb-4 sm:col-span-2">
                <dt className="text-sm font-medium text-on-surface-variant">
                  Descrição
                </dt>
                <dd className="break-words text-sm leading-6 text-on-surface">
                  {details.description ?? "Nenhuma descrição informada."}
                </dd>
              </div>
              <DetailField icon={CalendarDays} label="Datas" mono>
                {dateRange(details.startDate, details.endDate)}
              </DetailField>
              <DetailField icon={Clock3} label="Fuso horário" mono>
                {details.timeZone}
              </DetailField>
              <DetailField
                className="sm:col-span-2"
                icon={MapPin}
                label="Local"
              >
                {details.location ?? "Local a definir"}
              </DetailField>
            </dl>
            <div className="grid grid-cols-1 gap-3 border-t border-outline-variant pt-4 sm:grid-cols-2">
              <p className="text-xs leading-5 text-on-surface-variant">
                Criado em{" "}
                <time dateTime={details.createdAt}>
                  {formatTimestamp(details.createdAt)}
                </time>
              </p>
              <p className="text-xs leading-5 text-on-surface-variant sm:text-right">
                Atualizado em{" "}
                <time dateTime={details.updatedAt}>
                  {formatTimestamp(details.updatedAt)}
                </time>
              </p>
            </div>
          </Card>

          <aside className="flex flex-col gap-4">
            {canEdit ? (
              <Alert
                className="border-outline-variant bg-surface-container-low text-on-surface"
                role="status"
              >
                <Info aria-hidden="true" className="text-primary" />
                <AlertTitle>Rascunho privado</AlertTitle>
                <AlertDescription>
                  Este campeonato está salvo como rascunho privado. Você pode
                  atualizar nome, descrição, datas, local ou fuso horário em
                  Editar informações.
                </AlertDescription>
              </Alert>
            ) : (
              <Alert
                className="border-outline-variant bg-surface-container-low text-on-surface"
                role="status"
              >
                <Info aria-hidden="true" className="text-primary" />
                <AlertTitle>Somente visualização</AlertTitle>
                <AlertDescription>
                  Você participa deste campeonato como colaboradora com acesso
                  de leitura. Apenas a proprietária pode editar dados ou
                  gerenciar organizadoras.
                </AlertDescription>
              </Alert>
            )}
          </aside>
        </div>
      </div>
    </AuthenticatedShell>
  );
}

function DetailField({
  children,
  className,
  icon: Icon,
  label,
  mono = false,
}: {
  children: string;
  className?: string;
  icon: typeof CalendarDays;
  label: string;
  mono?: boolean;
}) {
  return (
    <div
      className={`flex flex-col gap-1.5 border-b border-outline-variant pb-4 ${className ?? ""}`}
    >
      <dt className="text-sm font-medium text-on-surface-variant">{label}</dt>
      <dd
        className={`flex min-w-0 items-start gap-2 break-words text-sm leading-6 text-on-surface ${mono ? "font-mono tabular-nums" : ""}`}
      >
        <Icon
          aria-hidden="true"
          className="mt-1 size-4 shrink-0 text-on-surface-variant"
        />
        <span className="min-w-0">{children}</span>
      </dd>
    </div>
  );
}
