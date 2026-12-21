"use client";

import {
  ArrowRight,
  CircleAlert,
  Clock3,
  Eye,
  LoaderCircle,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { fetchReceivedInvitationPageFromBff } from "@/features/invitations/client/dashboard-api";
import type {
  InvitationListResult,
  InvitationStatus,
  ReceivedInvitation,
} from "@/features/invitations/types";

const statusPresentation: Record<
  InvitationStatus,
  { label: string; className: string }
> = {
  PENDING: {
    label: "Pendente",
    className: "bg-warning-container text-on-warning-container",
  },
  ACCEPTED: {
    label: "Aceito",
    className: "bg-success-container text-on-success-container",
  },
  DECLINED: {
    label: "Recusado",
    className: "bg-surface-container-high text-on-surface",
  },
  REVOKED: {
    label: "Cancelado",
    className: "bg-surface-container-high text-on-surface",
  },
  REPLACED: {
    label: "Substituído",
    className: "bg-surface-container-high text-on-surface",
  },
  EXPIRED: {
    label: "Expirado",
    className: "bg-error-container text-on-error-container",
  },
};

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
    timeZone: "America/Sao_Paulo",
  }).format(date);
}

function invitationDescription(invitation: ReceivedInvitation): string {
  if (invitation.status === "PENDING") {
    return `Expira em ${formatDate(invitation.expiresAt)}`;
  }
  if (invitation.status === "EXPIRED") {
    return `Convite expirado em ${formatDate(invitation.expiresAt)}`;
  }
  if (invitation.status === "ACCEPTED") return "Convite aceito";
  if (invitation.status === "DECLINED") return "Convite recusado";
  if (invitation.status === "REVOKED")
    return "Convite cancelado pela proprietária";
  return "Este convite foi substituído por um novo";
}

function resultMessage(
  result: Exclude<InvitationListResult, { kind: "loaded" }>,
) {
  return result.kind === "unauthenticated"
    ? "Sua sessão expirou. Entre novamente para consultar seus convites."
    : "Não foi possível carregar seus convites. Tente novamente em instantes.";
}

export function ReceivedInvitationsPanel({
  initialResult,
}: {
  initialResult: InvitationListResult;
}) {
  const [pages, setPages] = useState(
    initialResult.kind === "loaded" ? [initialResult.page] : [],
  );
  const [error, setError] = useState(
    initialResult.kind === "loaded" ? null : resultMessage(initialResult),
  );
  const [isPending, startTransition] = useTransition();
  const invitations = pages.flatMap((page) => page.items);
  const nextCursor = pages.at(-1)?.nextCursor ?? null;

  function load(action: () => Promise<InvitationListResult>, append: boolean) {
    startTransition(async () => {
      const result = await action();
      if (result.kind !== "loaded") {
        setError(resultMessage(result));
        return;
      }
      setError(null);
      setPages((current) => {
        if (!append) return [result.page];
        const existingIds = new Set(
          current.flatMap((page) => page.items.map((item) => item.id)),
        );
        const newItems = result.page.items.filter(
          (item) => !existingIds.has(item.id),
        );
        return [...current, { ...result.page, items: newItems }];
      });
    });
  }

  return (
    <section
      aria-labelledby="received-invitations-heading"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          className="font-heading text-xl leading-6 font-bold text-on-surface"
          id="received-invitations-heading"
        >
          Convites recebidos
        </h2>
        {invitations.filter((item) => item.status === "PENDING").length > 0 ? (
          <Badge className="bg-warning-container text-on-warning-container">
            {invitations.filter((item) => item.status === "PENDING").length}{" "}
            pendente(s)
          </Badge>
        ) : null}
      </div>

      {error && invitations.length === 0 ? (
        <div className="space-y-3">
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>Não foi possível carregar os convites</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              disabled={isPending}
              onClick={() =>
                load(() => fetchReceivedInvitationPageFromBff(), false)
              }
            >
              {isPending ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />
              ) : (
                <RotateCcw aria-hidden="true" className="size-4" />
              )}
              Tentar novamente
            </Button>
            <Link
              className={buttonVariants({ variant: "outline" })}
              href="/auth/logout"
            >
              Sair da conta
            </Link>
          </div>
        </div>
      ) : invitations.length === 0 ? (
        <Card className="border-outline-variant bg-surface-container-lowest">
          <CardContent className="flex min-h-24 flex-col justify-center gap-1 p-4 sm:p-5">
            <p className="font-semibold text-on-surface">
              Nenhum convite recebido
            </p>
            <p className="text-sm leading-5 text-on-surface-variant">
              Quando alguém convidar você, o convite aparecerá aqui.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {invitations.map((invitation) => {
            const status = statusPresentation[invitation.status];
            return (
              <Card className="gap-0 p-4 sm:p-5" key={invitation.id}>
                <CardContent className="flex flex-col gap-4 p-0 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={status.className}>{status.label}</Badge>
                      {invitation.status === "PENDING" ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
                          <Eye aria-hidden="true" className="size-4" />
                          Acesso inicial: somente visualização
                        </span>
                      ) : null}
                    </div>
                    <h3 className="break-words font-heading text-lg leading-6 font-bold text-on-surface">
                      {invitation.championshipName}
                    </h3>
                    <p className="flex items-center gap-2 text-sm text-on-surface-variant">
                      <Clock3 aria-hidden="true" className="size-4 shrink-0" />
                      {invitationDescription(invitation)}
                    </p>
                  </div>
                  <Link
                    className={`${buttonVariants({ variant: invitation.status === "PENDING" ? "default" : "outline" })} min-h-11 w-full shrink-0 sm:w-auto`}
                    href={`/invitations/${encodeURIComponent(invitation.id)}`}
                  >
                    {invitation.status === "PENDING"
                      ? "Ver convite"
                      : "Ver estado"}
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {error && invitations.length > 0 ? (
        <div className="space-y-3">
          <Alert variant="destructive" role="alert">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>Não foi possível carregar mais convites</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
          {nextCursor ? (
            <Button
              disabled={isPending}
              onClick={() =>
                load(() => fetchReceivedInvitationPageFromBff(nextCursor), true)
              }
              variant="outline"
            >
              Tentar novamente
            </Button>
          ) : null}
        </div>
      ) : null}

      {nextCursor ? (
        <div className="flex justify-center border-t border-outline-variant pt-4">
          <Button
            disabled={isPending}
            onClick={() =>
              load(() => fetchReceivedInvitationPageFromBff(nextCursor), true)
            }
            variant="outline"
          >
            {isPending ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin"
              />
            ) : null}
            {isPending ? "Carregando…" : "Carregar mais convites"}
          </Button>
        </div>
      ) : null}
      {isPending ? (
        <p aria-live="polite" className="sr-only" role="status">
          Carregando convites.
        </p>
      ) : null}
    </section>
  );
}
