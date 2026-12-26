"use client";

import { CircleAlert, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useRef, useState } from "react";
import { removeCollaboratorAction } from "@/features/collaboration/server/invitation-actions";
import type { ChampionshipMember } from "@/features/collaboration/types";

const initialState = { kind: "idle" as const };

export function RemoveCollaboratorDialog({
  championshipId,
  member,
}: {
  championshipId: string;
  member: ChampionshipMember;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [version, setVersion] = useState(member.version);
  const [justification, setJustification] = useState("");
  const action = removeCollaboratorAction.bind(
    null,
    championshipId,
    member.userId,
  );
  const [state, formAction, pending] = useActionState(action, initialState);

  const conflict = state.kind === "conflict";

  return (
    <>
      <button
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-destructive/30 px-3 text-sm font-semibold text-destructive hover:bg-error-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destructive"
        onClick={() => dialogRef.current?.showModal()}
        type="button"
      >
        <Trash2 aria-hidden="true" className="size-4" />
        Remover
      </button>
      <dialog
        aria-labelledby="remove-member-title"
        aria-describedby="remove-member-description"
        className="m-auto w-[min(92vw,34rem)] rounded-xl border border-border bg-surface-container-lowest p-0 text-on-surface shadow-xl backdrop:bg-black/45 open:animate-in open:fade-in"
        ref={dialogRef}
      >
        {state.kind === "removed" ? (
          <div className="space-y-4 p-5 sm:p-6" role="status">
            <div className="space-y-2">
              <h2
                className="font-heading text-2xl leading-tight font-bold"
                id="remove-member-title"
              >
                Acesso removido
              </h2>
              <p className="text-sm leading-6 text-on-surface-variant">
                {state.message}
              </p>
            </div>
            <button
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              onClick={() => {
                dialogRef.current?.close();
                setJustification("");
                router.refresh();
              }}
              type="button"
            >
              Concluir
            </button>
          </div>
        ) : (
          <form action={formAction} className="space-y-5 p-5 sm:p-6">
            <input name="version" type="hidden" value={version} />
            <div className="space-y-2">
              <p className="flex items-center gap-2 text-sm font-semibold text-destructive">
                <CircleAlert aria-hidden="true" className="size-5" />
                Ação de acesso
              </p>
              <h2
                className="font-heading text-2xl leading-tight font-bold"
                id="remove-member-title"
              >
                Remover organizadora?
              </h2>
              <p
                className="text-sm leading-6 text-on-surface-variant"
                id="remove-member-description"
              >
                O acesso desta colaboradora será encerrado imediatamente. Ela
                não poderá mais consultar este campeonato.
              </p>
              <p className="break-all rounded-md bg-surface-container-low p-3 font-mono text-xs">
                {member.userId}
              </p>
              {member.permissions.includes("EDIT_CHAMPIONSHIP") ? (
                <p className="text-sm font-medium text-on-surface">
                  Permissão atual: pode editar informações do campeonato.
                </p>
              ) : (
                <p className="text-sm text-on-surface-variant">
                  Permissão atual: somente visualização.
                </p>
              )}
            </div>

            {conflict ? (
              <div
                className="rounded-md border border-warning bg-warning-container p-3 text-sm text-on-warning-container"
                role="alert"
              >
                <p className="font-semibold">A associação foi alterada</p>
                <p className="mt-1 leading-5">
                  {state.message}
                  {state.currentMember
                    ? ` Versão atual: ${state.currentMember.version}; permissões: ${state.currentMember.permissions.length ? "edição habilitada" : "somente visualização"}.`
                    : " Atualize a lista para confirmar o estado atual."}
                </p>
                {state.currentMember ? (
                  <button
                    className="mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                    onClick={() =>
                      setVersion(state.currentMember?.version ?? version)
                    }
                    type="button"
                  >
                    Revisar e confirmar usando a versão atual
                  </button>
                ) : null}
              </div>
            ) : null}
            {state.kind === "error" || state.kind === "invalid" ? (
              <p
                className="rounded-md bg-error-container p-3 text-sm text-on-error-container"
                role="alert"
              >
                {state.message}
              </p>
            ) : null}

            <div className="space-y-2">
              <label
                className="text-sm font-semibold"
                htmlFor={`remove-justification-${member.userId}`}
              >
                Justificativa *
              </label>
              <textarea
                className="min-h-28 w-full resize-y rounded-md border border-border bg-surface-container-lowest px-3 py-3 text-sm leading-6 outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                id={`remove-justification-${member.userId}`}
                maxLength={500}
                name="justification"
                onChange={(event) => setJustification(event.target.value)}
                required
                value={justification}
                aria-describedby={`remove-justification-help-${member.userId} remove-justification-count-${member.userId}`}
              />
              <p
                className="text-xs leading-5 text-on-surface-variant"
                id={`remove-justification-help-${member.userId}`}
              >
                A justificativa fica registrada no histórico interno de
                auditoria.
              </p>
              <p
                className="text-right font-mono text-xs text-on-surface-variant"
                id={`remove-justification-count-${member.userId}`}
              >
                {[...justification].length} / 500
              </p>
            </div>
            <div className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:justify-end">
              <button
                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border px-5 text-sm font-semibold hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                onClick={() => dialogRef.current?.close()}
                type="button"
              >
                Cancelar
              </button>
              <button
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-error-container px-5 text-sm font-semibold text-on-error-container hover:bg-error-container/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destructive disabled:cursor-wait disabled:opacity-60"
                disabled={pending || (conflict && state.currentMember === null)}
                type="submit"
              >
                {pending ? "Removendo…" : "Remover organizadora"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
