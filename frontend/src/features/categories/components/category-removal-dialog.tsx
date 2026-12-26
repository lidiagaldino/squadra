"use client";

import { AlertTriangle, CircleAlert, CircleCheck, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import type { ChampionshipCategory } from "@/features/categories/types";
import {
  type CategoryRemovalState,
  removeCategoryAction,
} from "../server/actions";

const idle: CategoryRemovalState = { kind: "idle" };

export function CategoryRemovalDialog({
  championshipId,
  category,
}: {
  championshipId: string;
  category: ChampionshipCategory;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(category.version);
  const [currentCategory, setCurrentCategory] = useState(category);
  const [reviewedConflict, setReviewedConflict] = useState(false);
  const [justification, setJustification] = useState("");
  const action = removeCategoryAction.bind(null, championshipId, category.id);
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
      if (state.currentCategory) setCurrentCategory(state.currentCategory);
    }
  }, [state]);

  function reviewCurrentVersion() {
    if (state.kind !== "conflict" || !state.currentCategory) return;
    setVersion(state.currentCategory.version);
    setCurrentCategory(state.currentCategory);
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
        Remover
      </button>
      <dialog
        aria-labelledby={`remove-category-title-${category.id}`}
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
              id={`remove-category-title-${category.id}`}
            >
              Remover categoria?
            </h2>
            <p className="break-words text-sm leading-6 text-on-surface-variant">
              <strong className="text-on-surface">
                {currentCategory.name}
              </strong>{" "}
              será removida permanentemente. Esta ação não pode ser desfeita.
            </p>
          </header>

          <div className="rounded-lg border border-warning/50 bg-warning-container p-3 text-sm leading-6 text-on-warning-container">
            Categorias com equipes ou outros registros vinculados não podem ser
            removidas. Nenhum dado dependente será excluído em cascata.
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
                  ? "Não é possível remover"
                  : "Não foi possível remover"}
              </p>
              <p className="mt-1 leading-6">{state.message}</p>
            </div>
          ) : null}
          {state.kind === "conflict" ? (
            <div
              className="rounded-lg border border-warning bg-warning-container p-3 text-sm text-on-warning-container"
              role="alert"
            >
              <p className="font-semibold">A versão da categoria mudou</p>
              <p className="mt-1 leading-6">{state.message}</p>
              {state.currentCategory ? (
                <p className="mt-2">
                  Nome atual: <strong>{state.currentCategory.name}</strong> ·
                  versão {state.currentCategory.version}
                </p>
              ) : null}
              {state.currentCategory && !reviewedConflict ? (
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
                  Confira os dados e confirme novamente; a remoção não foi
                  repetida automaticamente.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-2">
            <label
              className="text-sm font-semibold"
              htmlFor={`remove-justification-${category.id}`}
            >
              Justificativa *
            </label>
            <textarea
              autoFocus
              aria-describedby={`remove-justification-help-${category.id} remove-justification-count-${category.id}`}
              className="min-h-24 w-full resize-y rounded-md border border-border bg-surface-container-lowest px-3 py-3 text-sm leading-6 outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
              id={`remove-justification-${category.id}`}
              maxLength={500}
              name="justification"
              onChange={(event) => setJustification(event.target.value)}
              required
              value={justification}
            />
            <p
              className="text-xs leading-5 text-on-surface-variant"
              id={`remove-justification-help-${category.id}`}
            >
              O motivo será preservado no registro de auditoria (até 500
              caracteres).
            </p>
            <p
              className="text-right font-mono text-xs text-on-surface-variant"
              id={`remove-justification-count-${category.id}`}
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
                  {pending ? "Removendo…" : "Confirmar remoção"}
                </button>
              </>
            )}
          </footer>
        </form>
      </dialog>
    </>
  );
}
