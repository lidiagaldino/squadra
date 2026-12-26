"use client";

import {
  AlertTriangle,
  CircleAlert,
  CircleCheck,
  EllipsisVertical,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  removeTeamAction,
  type TeamRemovalState,
} from "@/features/teams/server/actions";
import type { ChampionshipTeam } from "@/features/teams/types";

const idle: TeamRemovalState = { kind: "idle" };

export function TeamRemovalDialog({
  championshipId,
  categoryName,
  team,
  editHref,
}: {
  championshipId: string;
  categoryName: string;
  team: ChampionshipTeam;
  editHref: string;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(team.version);
  const [currentTeam, setCurrentTeam] = useState(team);
  const [reviewedConflict, setReviewedConflict] = useState(false);
  const [justification, setJustification] = useState("");
  const action = removeTeamAction.bind(
    null,
    championshipId,
    team.categoryId,
    team.id,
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
      if (state.currentTeam) setCurrentTeam(state.currentTeam);
    }
  }, [state]);

  function reviewCurrentVersion() {
    if (state.kind !== "conflict" || !state.currentTeam) return;
    setVersion(state.currentTeam.version);
    setCurrentTeam(state.currentTeam);
    setReviewedConflict(true);
  }

  return (
    <>
      <div className="hidden justify-end gap-2 lg:flex">
        <Link
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-outline-variant px-4 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          href={editHref}
        >
          Editar
        </Link>
        <button
          aria-haspopup="dialog"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-destructive/40 px-4 text-sm font-semibold text-destructive hover:bg-error-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          onClick={() => setOpen(true)}
          type="button"
        >
          Remover
        </button>
      </div>
      <details className="relative ml-auto w-fit open:z-40 lg:hidden">
        <summary
          aria-label={`Ações da equipe ${team.name}`}
          className="flex size-11 scroll-mb-32 cursor-pointer list-none items-center justify-center rounded-lg border border-outline-variant text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden"
        >
          <EllipsisVertical aria-hidden="true" className="size-5" />
        </summary>
        <div className="absolute right-0 bottom-full z-20 mb-2 flex min-w-40 flex-col rounded-lg border border-outline-variant bg-surface-container-lowest p-1 shadow-lg">
          <Link
            className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={editHref}
          >
            Editar
          </Link>
          <button
            aria-haspopup="dialog"
            className="inline-flex min-h-11 items-center rounded-md px-3 text-left text-sm font-semibold text-destructive hover:bg-error-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            onClick={(event) => {
              event.currentTarget.closest("details")?.removeAttribute("open");
              setOpen(true);
            }}
            type="button"
          >
            Remover
          </button>
        </div>
      </details>
      <dialog
        aria-labelledby={`remove-team-title-${team.id}`}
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
          <input name="name" type="hidden" value={currentTeam.name} />
          <input name="categoryId" type="hidden" value={team.categoryId} />
          <header className="space-y-2">
            <div className="flex size-11 items-center justify-center rounded-full bg-error-container text-on-error-container">
              <AlertTriangle aria-hidden="true" className="size-5" />
            </div>
            <h2
              className="font-heading text-2xl font-bold"
              id={`remove-team-title-${team.id}`}
            >
              Excluir equipe?
            </h2>
            <p className="break-words text-sm leading-6 text-on-surface-variant">
              <strong className="text-on-surface">{currentTeam.name}</strong>{" "}
              será removida permanentemente. Esta ação não pode ser desfeita.
            </p>
            <p className="text-sm text-on-surface-variant">
              Categoria:{" "}
              <strong className="text-on-surface">{categoryName}</strong>
            </p>
          </header>

          <div className="rounded-lg border border-warning/50 bg-warning-container p-3 text-sm leading-6 text-on-warning-container">
            Equipes com registros vinculados não podem ser excluídas. Nenhum
            dado dependente será removido em cascata.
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
              <p className="font-semibold">A versão da equipe mudou</p>
              <p className="mt-1 leading-6">{state.message}</p>
              {state.currentTeam ? (
                <p className="mt-2">
                  Nome atual: <strong>{state.currentTeam.name}</strong> · versão{" "}
                  {state.currentTeam.version}
                </p>
              ) : null}
              {state.currentTeam && !reviewedConflict ? (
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
                  A exclusão não foi repetida automaticamente. Confirme
                  novamente após revisar os dados.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-2">
            <label
              className="text-sm font-semibold"
              htmlFor={`remove-team-justification-${team.id}`}
            >
              Justificativa *
            </label>
            <textarea
              aria-describedby={`remove-team-justification-help-${team.id} remove-team-justification-count-${team.id}`}
              className="min-h-24 w-full resize-y rounded-md border border-border bg-surface-container-lowest px-3 py-3 text-sm leading-6 outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
              id={`remove-team-justification-${team.id}`}
              maxLength={500}
              name="justification"
              onChange={(event) => setJustification(event.target.value)}
              required
              value={justification}
            />
            <p
              className="text-xs leading-5 text-on-surface-variant"
              id={`remove-team-justification-help-${team.id}`}
            >
              O motivo será preservado no registro de auditoria.
            </p>
            <p
              className="text-right font-mono text-xs text-on-surface-variant"
              id={`remove-team-justification-count-${team.id}`}
              aria-live="polite"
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
                  router.refresh();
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
                  {pending ? "Excluindo…" : "Excluir equipe"}
                </button>
              </>
            )}
          </footer>
        </form>
      </dialog>
    </>
  );
}
