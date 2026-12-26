"use client";

import {
  CalendarClock,
  CircleAlert,
  CircleCheck,
  RotateCw,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { manageSentInvitationAction } from "@/features/collaboration/server/invitation-actions";
import type { SentChampionshipInvitation } from "@/features/collaboration/types";

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? "—"
    : new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "medium",
        timeZone: "America/Sao_Paulo",
      }).format(date);
}

function invitationStatus(invitation: SentChampionshipInvitation) {
  if (
    invitation.status === "PENDING" &&
    Date.parse(invitation.expiresAt) <= Date.now()
  )
    return "EXPIRED";
  return invitation.status;
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    PENDING: "Pendente",
    ACCEPTED: "Aceito",
    DECLINED: "Recusado",
    REVOKED: "Cancelado",
    REPLACED: "Substituído",
    EXPIRED: "Expirado",
  };
  return labels[status] ?? "Indisponível";
}

function InvitationRow({
  championshipId,
  invitation,
}: {
  championshipId: string;
  invitation: SentChampionshipInvitation;
}) {
  const action = manageSentInvitationAction.bind(
    null,
    championshipId,
    invitation.id,
  );
  const [state, formAction, pending] = useActionState(action, {
    kind: "idle" as const,
  });
  const router = useRouter();
  const status = invitationStatus(invitation);
  const canCancel = status === "PENDING";
  const canReissue = status !== "ACCEPTED";

  useEffect(() => {
    if (state.kind === "cancelled" || state.kind === "reissued")
      router.refresh();
  }, [router, state]);

  return (
    <Card className="gap-0 p-4 sm:p-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              className={
                status === "PENDING"
                  ? "bg-warning-container text-on-warning-container"
                  : "bg-surface-container-high text-on-surface"
              }
            >
              {statusLabel(status)}
            </Badge>
            <span className="text-xs text-on-surface-variant">
              Enviado em {formatDate(invitation.createdAt)}
            </span>
          </div>
          <p className="break-all font-mono text-sm text-on-surface">
            {invitation.recipientUserId}
          </p>
          <p className="flex items-center gap-2 text-sm text-on-surface-variant">
            <CalendarClock aria-hidden="true" className="size-4 shrink-0" />
            Expira em {formatDate(invitation.expiresAt)}
          </p>
          {status === "ACCEPTED" ? (
            <p className="text-xs text-on-surface-variant">
              A pessoa já participa como colaboradora.
            </p>
          ) : null}
        </div>
        {canCancel || canReissue ? (
          <form action={formAction} className="flex flex-col gap-2 sm:flex-row">
            <input
              name="recipientUserId"
              type="hidden"
              value={invitation.recipientUserId}
            />
            {canCancel ? (
              <button
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-border px-3 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                disabled={pending}
                name="operation"
                type="submit"
                value="cancel"
              >
                <X aria-hidden="true" className="size-4" />
                {pending ? "Processando…" : "Cancelar convite"}
              </button>
            ) : null}
            {canReissue ? (
              <button
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                disabled={pending}
                name="operation"
                type="submit"
                value="reissue"
              >
                <RotateCw aria-hidden="true" className="size-4" />
                {pending ? "Processando…" : "Renovar convite"}
              </button>
            ) : null}
          </form>
        ) : null}
      </div>
      {state.kind === "cancelled" || state.kind === "reissued" ? (
        <p
          className="mt-4 flex items-center gap-2 border-t border-border pt-3 text-sm text-primary"
          role="status"
        >
          <CircleCheck aria-hidden="true" className="size-4" />
          {state.message}
        </p>
      ) : null}
      {state.kind === "error" ? (
        <p
          className="mt-4 flex items-center gap-2 border-t border-border pt-3 text-sm text-destructive"
          role="alert"
        >
          <CircleAlert aria-hidden="true" className="size-4" />
          {state.message}
        </p>
      ) : null}
    </Card>
  );
}

export function SentInvitationsList({
  championshipId,
  items,
}: {
  championshipId: string;
  items: SentChampionshipInvitation[];
}) {
  if (items.length === 0) {
    return (
      <Card className="items-center gap-3 px-5 py-10 text-center">
        <div className="flex size-14 items-center justify-center rounded-full bg-lime-accent-container text-on-lime-accent-container">
          <CalendarClock aria-hidden="true" className="size-7" />
        </div>
        <h2 className="font-heading text-xl font-bold text-on-surface">
          Nenhum convite enviado
        </h2>
        <p className="max-w-md text-sm leading-6 text-on-surface-variant">
          Convites enviados para este campeonato aparecerão aqui.
        </p>
      </Card>
    );
  }
  return (
    <div className="space-y-3">
      {items.map((invitation) => (
        <InvitationRow
          championshipId={championshipId}
          invitation={invitation}
          key={invitation.id}
        />
      ))}
    </div>
  );
}
