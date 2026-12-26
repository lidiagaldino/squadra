"use client";

import { CircleAlert, CircleCheck, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  type RosterFormState,
  removeRosterMembershipAction,
} from "@/features/rosters/server/actions";
import type { RosterItem } from "@/features/rosters/types";

const idle: RosterFormState = { kind: "idle" };

export function RosterRemovalDialog({
  championshipId,
  categoryId,
  teamId,
  membership,
}: {
  championshipId: string;
  categoryId: string;
  teamId: string;
  membership: RosterItem;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [justification, setJustification] = useState("");
  const [version, setVersion] = useState(membership.version);
  const [reviewed, setReviewed] = useState(false);
  const action = removeRosterMembershipAction.bind(
    null,
    championshipId,
    categoryId,
    teamId,
    membership.membershipId,
  );
  const [state, formAction, pending] = useActionState(action, idle);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLTextAreaElement>("textarea")?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (state.kind === "removed") {
      setOpen(false);
      router.refresh();
    } else if (
      state.kind === "invalid" ||
      state.kind === "error" ||
      state.kind === "conflict"
    ) {
      setJustification(state.values.justification);
      if (state.kind === "conflict") setReviewed(false);
    }
  }, [router, state]);

  return (
    <>
      <button
        ref={triggerRef}
        aria-haspopup="dialog"
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-destructive/40 px-4 text-sm font-semibold text-destructive hover:bg-error-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        onClick={() => setOpen(true)}
        type="button"
      >
        Remover
      </button>
      <dialog
        aria-labelledby={`roster-remove-title-${membership.membershipId}`}
        className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border border-outline-variant bg-surface-container-lowest p-0 text-on-surface shadow-2xl backdrop:bg-scrim/50 open:flex open:flex-col"
        onCancel={(event) => {
          event.preventDefault();
          if (state.kind !== "removed") setOpen(false);
        }}
        onClose={() => {
          setOpen(false);
          if (state.kind !== "removed") triggerRef.current?.focus();
        }}
        ref={dialogRef}
      >
        <form action={formAction} className="space-y-5 p-5 sm:p-6">
          <input name="version" type="hidden" value={version} />
          <header className="space-y-2">
            <div className="flex size-11 items-center justify-center rounded-full bg-error-container text-on-error-container">
              <Trash2 aria-hidden="true" className="size-5" />
            </div>
            <h2
              className="font-heading text-xl font-bold"
              id={`roster-remove-title-${membership.membershipId}`}
            >
              Remover atleta do elenco?
            </h2>
            <p className="text-sm leading-6 text-on-surface-variant">
              <strong>{membership.fullName}</strong> deixará o elenco ativo. O
              cadastro no campeonato e o histórico de participação serão
              preservados.
            </p>
          </header>
          {state.kind === "removed" ? (
            <div
              className="rounded-lg bg-lime-accent-container p-3 text-sm"
              role="status"
            >
              <CircleCheck aria-hidden="true" className="mr-2 inline size-4" />
              {state.message}
            </div>
          ) : null}
          {state.kind === "invalid" ||
          state.kind === "error" ||
          state.kind === "conflict" ? (
            <div
              className="space-y-2 rounded-lg bg-error-container p-3 text-sm text-on-error-container"
              role="alert"
            >
              <p>
                <CircleAlert
                  aria-hidden="true"
                  className="mr-2 inline size-4"
                />
                {state.message}
              </p>
              {state.kind === "conflict" && state.currentMembership ? (
                <>
                  <p>
                    Versão atual: {state.currentMembership.version}. Confira a
                    justificativa antes de reenviar.
                  </p>
                  {!reviewed ? (
                    <button
                      className="min-h-11 rounded-lg border border-destructive/40 px-3 font-semibold focus-visible:outline focus-visible:outline-2"
                      onClick={() => {
                        setVersion(state.currentMembership?.version ?? version);
                        setReviewed(true);
                      }}
                      type="button"
                    >
                      Usar versão atual
                    </button>
                  ) : (
                    <p className="text-xs">
                      A versão foi atualizada. A remoção ainda não foi
                      reenviada.
                    </p>
                  )}
                </>
              ) : null}
            </div>
          ) : null}
          <div className="space-y-2">
            <label
              className="text-sm font-semibold"
              htmlFor={`roster-remove-reason-${membership.membershipId}`}
            >
              Justificativa <span aria-hidden="true">*</span>
            </label>
            <textarea
              id={`roster-remove-reason-${membership.membershipId}`}
              name="justification"
              onChange={(event) => setJustification(event.target.value)}
              required
              rows={3}
              value={justification}
              className="min-h-24 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-base outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            />
            <p className="text-xs text-on-surface-variant">
              {Array.from(justification).length}/500 caracteres.
            </p>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              className="min-h-11 rounded-lg border border-outline-variant px-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              disabled={pending}
              onClick={() => setOpen(false)}
              type="button"
            >
              Cancelar
            </button>
            <button
              className="min-h-11 rounded-lg bg-destructive px-4 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
              disabled={
                pending ||
                (state.kind === "conflict" &&
                  (!state.currentMembership || !reviewed))
              }
              type="submit"
            >
              {pending ? "Removendo…" : "Remover do elenco"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
