"use client";

import {
  CircleAlert,
  CircleCheck,
  Info,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  type PublicAuthorizationState,
  setAthletePublicAuthorizationAction,
} from "@/features/athletes/server/actions";
import type { ChampionshipAthlete } from "@/features/athletes/types";

const idle: PublicAuthorizationState = { kind: "idle" };

export function PublicAuthorizationPanel({
  championshipId,
  athlete,
  canManage,
}: {
  championshipId: string;
  athlete: ChampionshipAthlete;
  canManage: boolean;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [targetAuthorized, setTargetAuthorized] = useState(false);
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(athlete.version);
  const [authorized, setAuthorized] = useState(athlete.publicRosterAuthorized);
  const [adultEligibilityAttested, setAdultEligibilityAttested] =
    useState(false);
  const [authorizationAttested, setAuthorizationAttested] = useState(false);
  const [justification, setJustification] = useState("");
  const [reviewedConflict, setReviewedConflict] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const action = setAthletePublicAuthorizationAction.bind(
    null,
    championshipId,
    athlete.id,
  );
  const [state, formAction, pending] = useActionState(action, idle);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog
        .querySelector<HTMLElement>("input[type='checkbox'], textarea")
        ?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    setVersion(athlete.version);
    setAuthorized(athlete.publicRosterAuthorized);
  }, [athlete.version, athlete.publicRosterAuthorized]);

  useEffect(() => {
    if (state.kind !== "idle") setShowResult(true);
    if (
      state.kind === "invalid" ||
      state.kind === "error" ||
      state.kind === "conflict"
    ) {
      setTargetAuthorized(state.values.authorized);
      setAdultEligibilityAttested(state.values.attestsAdultEligibility);
      setAuthorizationAttested(state.values.attestsAuthorizationObtained);
      setJustification(state.values.justification);
    }
    if (state.kind === "conflict") setReviewedConflict(false);
    if (state.kind === "saved") {
      setAuthorized(state.authorized);
      setVersion(state.version);
      setSuccessMessage(state.message);
      setOpen(false);
      router.refresh();
    }
  }, [router, state]);

  function openMutation(nextAuthorized: boolean) {
    setTargetAuthorized(nextAuthorized);
    setAdultEligibilityAttested(false);
    setAuthorizationAttested(false);
    setJustification("");
    setReviewedConflict(false);
    setShowResult(false);
    setSuccessMessage("");
    setOpen(true);
  }

  function reviewCurrentVersion() {
    if (state.kind !== "conflict" || !state.currentAuthorization) return;
    setVersion(state.currentAuthorization.version);
    setAuthorized(state.currentAuthorization.authorized);
    setReviewedConflict(true);
  }

  const titleId = `public-authorization-title-${athlete.id}`;
  const dialogTitleId = `public-authorization-dialog-title-${athlete.id}`;
  const dialogDescriptionId = `public-authorization-description-${athlete.id}`;
  const justificationId = `public-authorization-justification-${athlete.id}`;
  const justificationHelpId = `public-authorization-help-${athlete.id}`;
  const justificationCountId = `public-authorization-count-${athlete.id}`;

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-lg border border-outline-variant bg-surface-container-lowest p-4 sm:p-5"
    >
      <div className="flex items-center gap-2">
        <LockKeyhole aria-hidden="true" className="size-5 text-primary" />
        <h2
          className="font-heading text-lg font-bold text-on-surface"
          id={titleId}
        >
          Divulgação pública
        </h2>
      </div>
      <p className="mt-2 text-sm leading-6 text-on-surface-variant">
        {authorized
          ? "Há autorização registrada para uso futuro do nome e dos números de camisa."
          : "Não há autorização registrada. O cadastro permanece privado e não é publicado."}
      </p>
      <div className="mt-3 flex gap-2 rounded-md bg-surface-container-low p-3 text-sm leading-6 text-on-surface-variant">
        <Info
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-primary"
        />
        <p>
          Registrar ou revogar a autorização não publica informações. Não há
          página pública de atletas nesta etapa.
        </p>
      </div>
      {successMessage ? (
        <p
          className="mt-3 flex items-center gap-2 text-sm font-semibold text-primary"
          role="status"
        >
          <CircleCheck aria-hidden="true" className="size-4" />
          {successMessage}
        </p>
      ) : null}
      {canManage ? (
        <button
          className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-primary px-4 text-sm font-semibold text-primary hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:w-auto"
          onClick={() => openMutation(!authorized)}
          type="button"
        >
          <ShieldCheck aria-hidden="true" className="size-4" />
          {authorized ? "Revogar autorização" : "Registrar autorização"}
        </button>
      ) : null}

      <dialog
        aria-describedby={dialogDescriptionId}
        aria-labelledby={dialogTitleId}
        className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border border-outline-variant bg-surface-container-lowest p-0 text-on-surface shadow-2xl backdrop:bg-scrim/50 open:flex open:flex-col"
        onCancel={(event) => {
          event.preventDefault();
          if (!pending) setOpen(false);
        }}
        onClose={() => setOpen(false)}
        ref={dialogRef}
      >
        <form action={formAction} className="space-y-5 p-5 sm:p-6">
          <input
            name="authorized"
            type="hidden"
            value={String(targetAuthorized)}
          />
          <input name="version" type="hidden" value={version} />
          <header className="space-y-2">
            <div className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
              <ShieldCheck aria-hidden="true" className="size-5" />
            </div>
            <h3 className="font-heading text-2xl font-bold" id={dialogTitleId}>
              {targetAuthorized
                ? "Registrar autorização?"
                : "Revogar autorização?"}
            </h3>
            <p
              className="break-words text-sm leading-6 text-on-surface-variant"
              id={dialogDescriptionId}
            >
              {targetAuthorized
                ? "Confirme a elegibilidade e a autorização de " +
                  athlete.fullName +
                  " para divulgação futura do nome e dos números de camisa."
                : "A autorização de " +
                  athlete.fullName +
                  " deixará de valer para divulgações futuras."}{" "}
              Esta ação não publica informações.
            </p>
          </header>

          {targetAuthorized ? (
            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold">
                Confirmações necessárias
              </legend>
              <label className="flex min-h-11 items-start gap-3 rounded-md border border-border p-3 text-sm leading-6 focus-within:ring-2 focus-within:ring-primary/40">
                <input
                  checked={adultEligibilityAttested}
                  className="mt-1 size-4 shrink-0 accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  name="attestsAdultEligibility"
                  onChange={(event) =>
                    setAdultEligibilityAttested(event.target.checked)
                  }
                  type="checkbox"
                  value="true"
                />
                <span>
                  Confirmo que esta atleta é adulta e elegível para esta
                  autorização.
                </span>
              </label>
              <label className="flex min-h-11 items-start gap-3 rounded-md border border-border p-3 text-sm leading-6 focus-within:ring-2 focus-within:ring-primary/40">
                <input
                  checked={authorizationAttested}
                  className="mt-1 size-4 shrink-0 accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  name="attestsAuthorizationObtained"
                  onChange={(event) =>
                    setAuthorizationAttested(event.target.checked)
                  }
                  type="checkbox"
                  value="true"
                />
                <span>
                  Confirmo que a autorização para divulgar o nome e os números
                  de camisa foi obtida.
                </span>
              </label>
            </fieldset>
          ) : (
            <div className="rounded-md border border-warning/50 bg-warning-container p-3 text-sm leading-6 text-on-warning-container">
              A revogação será registrada para consultas futuras. A Squadra não
              publica nem mantém uma página pública de atletas nesta etapa.
            </div>
          )}

          {showResult &&
          (state.kind === "invalid" || state.kind === "error") ? (
            <div
              className="rounded-lg border border-destructive/30 bg-error-container p-3 text-sm text-on-error-container"
              role="alert"
            >
              <p className="flex items-center gap-2 font-semibold">
                <CircleAlert aria-hidden="true" className="size-4" />
                {state.kind === "invalid"
                  ? "Revise os campos"
                  : "Não foi possível salvar a autorização"}
              </p>
              <p className="mt-1 leading-6">{state.message}</p>
            </div>
          ) : null}
          {showResult && state.kind === "conflict" ? (
            <div
              className="rounded-lg border border-warning bg-warning-container p-3 text-sm text-on-warning-container"
              role="alert"
            >
              <p className="font-semibold">O cadastro foi alterado</p>
              <p className="mt-1 leading-6">{state.message}</p>
              {state.currentAuthorization ? (
                <p className="mt-2">
                  Estado atual:{" "}
                  {state.currentAuthorization.authorized
                    ? "autorização registrada"
                    : "sem autorização"}{" "}
                  · versão {state.currentAuthorization.version}
                </p>
              ) : (
                <p className="mt-2">
                  Não foi possível consultar a versão atual. Feche esta janela e
                  atualize os detalhes antes de tentar novamente.
                </p>
              )}
              {state.currentAuthorization && !reviewedConflict ? (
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
                  Revise a autorização e confirme novamente. A solicitação
                  anterior não foi repetida.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-2">
            <label className="text-sm font-semibold" htmlFor={justificationId}>
              Justificativa *
            </label>
            <textarea
              aria-describedby={`${justificationHelpId} ${justificationCountId}`}
              className="min-h-24 w-full resize-y rounded-md border border-border bg-surface-container-lowest px-3 py-3 text-sm leading-6 outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
              id={justificationId}
              name="justification"
              onChange={(event) => setJustification(event.target.value)}
              required
              value={justification}
            />
            <p
              className="text-xs leading-5 text-on-surface-variant"
              id={justificationHelpId}
            >
              Motivo obrigatório para registrar a mudança; até 500 caracteres.
            </p>
            <p
              aria-live="polite"
              className="text-right font-mono text-xs text-on-surface-variant"
              id={justificationCountId}
            >
              {Array.from(justification).length} / 500
            </p>
          </div>

          <footer className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <button
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border px-5 text-sm font-semibold hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
              disabled={pending}
              onClick={() => setOpen(false)}
              type="button"
            >
              Cancelar
            </button>
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-60"
              disabled={
                pending ||
                (showResult &&
                  state.kind === "conflict" &&
                  (!reviewedConflict || !state.currentAuthorization))
              }
              type="submit"
            >
              {pending
                ? "Salvando…"
                : targetAuthorized
                  ? "Confirmar autorização"
                  : "Confirmar revogação"}
            </button>
          </footer>
        </form>
      </dialog>
    </section>
  );
}
