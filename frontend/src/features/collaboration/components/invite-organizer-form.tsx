"use client";

import { ArrowLeft, CircleAlert, CircleCheck, UserPlus } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { inviteOrganizerAction } from "@/features/collaboration/server/invitation-actions";

const initialState = { kind: "idle" as const };

export function InviteOrganizerForm({
  championshipId,
}: {
  championshipId: string;
}) {
  const action = inviteOrganizerAction.bind(null, championshipId);
  const [state, formAction, pending] = useActionState(action, initialState);
  const [recipientUserId, setRecipientUserId] = useState("");

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <Link
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        href={`/championships/${encodeURIComponent(championshipId)}/collaborators`}
      >
        <ArrowLeft aria-hidden="true" className="size-5" />
        Voltar para organizadoras
      </Link>
      <header className="space-y-2">
        <p className="font-mono text-xs tracking-wide text-on-surface-variant">
          COLABORAÇÃO
        </p>
        <h1 className="font-heading text-3xl leading-tight font-bold text-on-surface">
          Convidar organizadora
        </h1>
        <p className="max-w-xl text-sm leading-6 text-on-surface-variant">
          Convide uma conta Squadra já existente. O convite concede acesso
          somente para visualização.
        </p>
      </header>

      {state.kind === "created" ? (
        <div
          className="rounded-lg border border-primary/30 bg-lime-accent-container p-4 text-on-lime-accent-container"
          role="status"
        >
          <p className="flex items-center gap-2 font-semibold">
            <CircleCheck aria-hidden="true" className="size-5" />
            Convite enviado
          </p>
          <p className="mt-2 text-sm leading-6">{state.message}</p>
          <p className="mt-3 break-all font-mono text-xs">
            {state.recipientUserId}
          </p>
          <Link
            className="mt-4 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            href={`/championships/${encodeURIComponent(championshipId)}/collaborators/invitations`}
          >
            Ver convites enviados
          </Link>
        </div>
      ) : null}

      <form
        action={formAction}
        className="space-y-5 rounded-lg border border-border bg-surface-container-lowest p-4 sm:p-6"
      >
        <div className="space-y-2">
          <label
            className="text-sm font-semibold text-on-surface"
            htmlFor="recipientUserId"
          >
            Identificador Squadra *
          </label>
          <p
            className="text-sm leading-6 text-on-surface-variant"
            id="recipient-help"
          >
            Peça à organizadora que copie o identificador no menu da conta.
          </p>
          <input
            autoComplete="off"
            className="min-h-12 w-full rounded-md border border-border bg-surface-container-lowest px-3 font-mono text-sm text-on-surface outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            id="recipientUserId"
            maxLength={36}
            name="recipientUserId"
            onChange={(event) => setRecipientUserId(event.target.value)}
            pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
            placeholder="Cole o identificador Squadra"
            required
            value={recipientUserId}
            aria-describedby="recipient-help"
          />
          <p className="text-xs text-on-surface-variant">
            Use o UUID local compartilhado pela própria pessoa.
          </p>
        </div>

        {state.kind === "invalid" || state.kind === "error" ? (
          <div
            className="rounded-md border border-destructive/30 bg-error-container p-3 text-sm text-on-error-container"
            role="alert"
          >
            <p className="flex items-center gap-2 font-semibold">
              <CircleAlert aria-hidden="true" className="size-4" />
              Não foi possível enviar
            </p>
            <p className="mt-1 leading-5">{state.message}</p>
          </div>
        ) : null}

        <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Link
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border px-5 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={`/championships/${encodeURIComponent(championshipId)}/collaborators`}
          >
            Cancelar
          </Link>
          <button
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-60"
            disabled={pending}
            type="submit"
          >
            <UserPlus aria-hidden="true" className="size-4" />
            {pending ? "Enviando convite…" : "Enviar convite"}
          </button>
        </div>
      </form>
    </div>
  );
}
