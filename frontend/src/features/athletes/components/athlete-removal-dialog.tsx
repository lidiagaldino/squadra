"use client";

import { AlertTriangle, CircleAlert, CircleCheck, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  type AthleteRemovalState,
  removeAthleteAction,
} from "@/features/athletes/server/actions";
import type {
  ChampionshipAthlete,
  ChampionshipAthleteListItem,
} from "@/features/athletes/types";

const idle: AthleteRemovalState = { kind: "idle" };

export function AthleteRemovalDialog({
  championshipId,
  athlete,
}: {
  championshipId: string;
  athlete: ChampionshipAthlete | ChampionshipAthleteListItem;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(
    "version" in athlete ? athlete.version : 0,
  );
  const [currentAthlete, setCurrentAthlete] = useState(athlete);
  const [reviewedConflict, setReviewedConflict] = useState(false);
  const [justification, setJustification] = useState("");
  const action = removeAthleteAction.bind(null, championshipId, athlete.id);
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
    if (
      state.kind === "invalid" ||
      state.kind === "error" ||
      state.kind === "dependency" ||
      state.kind === "conflict"
    ) {
      setJustification(state.values.justification);
    }
    if (state.kind === "conflict") {
      setReviewedConflict(false);
      if (state.currentAthlete) setCurrentAthlete(state.currentAthlete);
    }
  }, [state]);

  function reviewCurrentVersion() {
    if (state.kind !== "conflict" || !state.currentAthlete) return;
    setVersion(state.currentAthlete.version);
    setCurrentAthlete(state.currentAthlete);
    setReviewedConflict(true);
  }

  return (
    <>
      <button
        aria-haspopup="dialog"
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-destructive/40 px-4 text-sm font-semibold text-destructive hover:bg-error-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        onClick={() => setOpen(true)}
        type="button"
      >
        <Trash2 aria-hidden="true" className="size-4" />
        Excluir
      </button>
      <dialog
        aria-labelledby={`remove-athlete-title-${athlete.id}`}
        className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border border-outline-variant bg-surface-container-lowest p-0 text-on-surface shadow-2xl backdrop:bg-scrim/50 open:flex open:flex-col"
        onCancel={(event) => {
          event.preventDefault();
          if (state.kind !== "removed") setOpen(false);
        }}
        onClose={() => setOpen(false)}
        ref={dialogRef}
      >
        <form action={formAction} className="space-y-5 p-5 sm:p-6">
          <input name="version" type="hidden" value={version} />
          <header className="space-y-2">
            <div className="flex size-11 items-center justify-center rounded-full bg-error-container text-on-error-container">
              <AlertTriangle aria-hidden="true" className="size-5" />
            </div>
            <h2
              className="font-heading text-2xl font-bold"
              id={`remove-athlete-title-${athlete.id}`}
            >
              Excluir atleta?
            </h2>
            <p className="break-words text-sm leading-6 text-on-surface-variant">
              <strong className="text-on-surface">
                {currentAthlete.fullName}
              </strong>{" "}
              será excluída permanentemente. Esta ação não pode ser desfeita.
            </p>
          </header>

          <div className="rounded-lg border border-warning/50 bg-warning-container p-3 text-sm leading-6 text-on-warning-container">
            Atletas com vínculos de elenco ou outros registros dependentes não
            podem ser excluídas. Nenhum dado relacionado será removido em
            cascata.
          </div>

          {state.kind === "removed" ? (
            <p
              className="flex items-center gap-2 text-sm font-semibold text-primary"
              role="status"
            >
              <CircleCheck aria-hidden="true" className="size-5" />
              {state.message}
            </p>
          ) : null}
          {state.kind === "invalid" ||
          state.kind === "error" ||
          state.kind === "dependency" ? (
            <div
              className="rounded-lg border border-destructive/30 bg-error-container p-3 text-sm text-on-error-container"
              role="alert"
            >
              <p className="flex items-center gap-2 font-semibold">
                <CircleAlert aria-hidden="true" className="size-4" />
                {state.kind === "dependency"
                  ? "Não é possível excluir"
                  : "Não foi possível excluir"}
              </p>
              <p className="mt-1 leading-6">{state.message}</p>
            </div>
          ) : null}
          {state.kind === "conflict" ? (
            <div
              className="rounded-lg border border-warning bg-warning-container p-3 text-sm text-on-warning-container"
              role="alert"
            >
              <p className="font-semibold">A versão do cadastro mudou</p>
              <p className="mt-1 leading-6">{state.message}</p>
              {state.currentAthlete ? (
                <p className="mt-2">
                  Nome atual: <strong>{state.currentAthlete.fullName}</strong> ·
                  versão {state.currentAthlete.version}
                </p>
              ) : null}
              {state.currentAthlete && !reviewedConflict ? (
                <button
                  className="mt-3 inline-flex min-h-11 items-center rounded-md border border-current px-3 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                  onClick={reviewCurrentVersion}
                  type="button"
                >
                  Revisar versão atual
                </button>
              ) : null}
              {reviewedConflict ? (
                <p className="mt-2">
                  Confira os dados e confirme novamente; a exclusão não foi
                  repetida automaticamente.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-2">
            <label
              className="text-sm font-semibold"
              htmlFor={`remove-athlete-justification-${athlete.id}`}
            >
              Justificativa *
            </label>
            <textarea
              aria-describedby={`remove-athlete-help-${athlete.id} remove-athlete-count-${athlete.id}`}
              className="min-h-24 w-full resize-y rounded-md border border-border bg-surface-container-lowest px-3 py-3 text-sm leading-6 outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
              id={`remove-athlete-justification-${athlete.id}`}
              onChange={(event) => setJustification(event.target.value)}
              required
              value={justification}
            />
            <input name="justification" type="hidden" value={justification} />
            <p
              className="text-xs leading-5 text-on-surface-variant"
              id={`remove-athlete-help-${athlete.id}`}
            >
              O motivo será preservado no registro de auditoria. Até 500
              caracteres.
            </p>
            <p
              aria-live="polite"
              className="text-right font-mono text-xs text-on-surface-variant"
              id={`remove-athlete-count-${athlete.id}`}
            >
              {Array.from(justification).length} / 500
            </p>
          </div>

          <footer className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:justify-end">
            {state.kind === "removed" ? (
              <button
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                onClick={() => {
                  setOpen(false);
                  router.push(
                    `/championships/${encodeURIComponent(championshipId)}/athletes`,
                  );
                }}
                type="button"
              >
                Fechar
              </button>
            ) : (
              <>
                <button
                  className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border px-5 text-sm font-semibold hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  onClick={() => setOpen(false)}
                  type="button"
                >
                  Cancelar
                </button>
                <button
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-destructive px-5 text-sm font-semibold text-white hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-60"
                  disabled={
                    pending || (state.kind === "conflict" && !reviewedConflict)
                  }
                  type="submit"
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                  {pending ? "Excluindo…" : "Confirmar exclusão"}
                </button>
              </>
            )}
          </footer>
        </form>
      </dialog>
    </>
  );
}
