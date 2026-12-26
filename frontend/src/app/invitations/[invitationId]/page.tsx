import { ArrowLeft, CircleAlert, Eye, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatedShell } from "@/components/layout/authenticated-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ChampionshipApiError } from "@/features/championships/server/api";
import { getAdminAccess } from "@/features/identity/server/admin-access";
import { InvitationDecisionActions } from "@/features/invitations/components/invitation-decision-actions";
import { fetchReceivedInvitationById } from "@/features/invitations/server/api";
import type {
  InvitationStatus,
  ReceivedInvitation,
} from "@/features/invitations/types";

type PageProps = { params: Promise<{ invitationId: string }> };

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

const statusText: Record<InvitationStatus, string> = {
  PENDING: "Pendente",
  ACCEPTED: "Aceito",
  DECLINED: "Recusado",
  REVOKED: "Cancelado",
  REPLACED: "Substituído",
  EXPIRED: "Expirado",
};

const statusBadgeClass: Record<InvitationStatus, string> = {
  PENDING: "bg-warning-container text-on-warning-container",
  ACCEPTED: "bg-success-container text-on-success-container",
  DECLINED: "bg-surface-container-high text-on-surface",
  REVOKED: "bg-surface-container-high text-on-surface",
  REPLACED: "bg-surface-container-high text-on-surface",
  EXPIRED: "bg-error-container text-on-error-container",
};

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "long",
    timeZone: "America/Sao_Paulo",
  }).format(date);
}

function terminalMessage(status: InvitationStatus) {
  switch (status) {
    case "ACCEPTED":
      return "Convite aceito. Você já pode acessar o campeonato com permissão somente visualização.";
    case "DECLINED":
      return "Você recusou este convite.";
    case "REVOKED":
      return "Este convite foi cancelado pela proprietária.";
    case "REPLACED":
      return "Este convite foi substituído por um convite mais recente.";
    case "EXPIRED":
      return "O prazo deste convite terminou. Peça à proprietária um novo convite.";
    case "PENDING":
      return "Você foi convidada para participar da organização deste campeonato no Squadra.";
  }
}

export default async function InvitationDetailsPage({ params }: PageProps) {
  const access = await getAdminAccess();
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "unavailable") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-xl items-center px-4 py-10">
        <Alert className="w-full" variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível consultar sua conta</AlertTitle>
          <AlertDescription>
            Tente novamente em instantes. Sua sessão continua protegida.
          </AlertDescription>
        </Alert>
      </main>
    );
  }

  const { invitationId } = await params;
  if (!uuidPattern.test(invitationId)) notFound();

  let invitation: ReceivedInvitation | null;
  try {
    invitation = await fetchReceivedInvitationById(invitationId);
  } catch (error) {
    if (
      error instanceof ChampionshipApiError &&
      error.kind === "unauthenticated"
    ) {
      redirect("/login");
    }
    return (
      <AuthenticatedShell
        pageTitle="Detalhes do convite"
        profile={access.profile}
      >
        <div className="space-y-5">
          <Link
            className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary"
            href="/dashboard"
          >
            <ArrowLeft aria-hidden="true" className="size-5" />
            Voltar para Meus campeonatos
          </Link>
          <Alert role="alert" variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>Não foi possível carregar o convite</AlertTitle>
            <AlertDescription>
              O serviço está temporariamente indisponível. Recarregue a página
              para tentar novamente.
            </AlertDescription>
          </Alert>
        </div>
      </AuthenticatedShell>
    );
  }

  if (!invitation) notFound();

  return (
    <AuthenticatedShell
      pageTitle="Detalhes do convite"
      profile={access.profile}
    >
      <div className="mx-auto flex max-w-3xl flex-col gap-6 md:gap-8">
        <Link
          className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          href="/dashboard"
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
          Voltar para Meus campeonatos
        </Link>

        <Card className="gap-0 overflow-hidden p-0">
          <div className="flex flex-col gap-2 border-b border-outline-variant bg-surface-container-low p-4 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-on-surface-variant">
              Convite para colaboração
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={statusBadgeClass[invitation.status]}>
                {statusText[invitation.status]}
              </Badge>
              {invitation.status === "PENDING" ? (
                <span className="text-xs text-on-surface-variant">
                  Expira em {formatDate(invitation.expiresAt)}
                </span>
              ) : null}
            </div>
          </div>

          <CardHeader className="gap-3 p-4 sm:p-6">
            <h1 className="break-words font-heading text-2xl leading-8 font-bold text-on-surface sm:text-3xl">
              {invitation.championshipName}
            </h1>
            <p className="text-sm leading-6 text-on-surface-variant">
              {terminalMessage(invitation.status)}
            </p>
          </CardHeader>

          <CardContent className="space-y-5 p-4 pt-0 sm:p-6 sm:pt-0">
            <Alert
              className="border-outline-variant bg-surface-container-low text-on-surface"
              role="status"
            >
              <Eye aria-hidden="true" className="text-primary" />
              <AlertTitle>Acesso inicial: somente visualização</AlertTitle>
              <AlertDescription>
                Ao aceitar, você poderá consultar o campeonato. A proprietária
                poderá ajustar suas permissões depois.
              </AlertDescription>
            </Alert>

            {invitation.status === "PENDING" ? (
              <InvitationDecisionActions invitationId={invitation.id} />
            ) : invitation.status === "ACCEPTED" ? (
              <Link
                className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                href={`/championships/${encodeURIComponent(invitation.championshipId)}`}
              >
                Acessar campeonato
                <LockKeyhole aria-hidden="true" className="size-4" />
              </Link>
            ) : (
              <Link
                className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                href="/dashboard"
              >
                Voltar para Meus campeonatos
              </Link>
            )}
          </CardContent>
        </Card>
      </div>
    </AuthenticatedShell>
  );
}
