"use client";

import { ArrowLeft, CircleAlert, CircleCheck, Save } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import {
  type AthleteFormState,
  createAthleteAction,
  updateAthleteAction,
} from "@/features/athletes/server/actions";
import type { ChampionshipAthlete } from "@/features/athletes/types";
import {
  athleteNameLength,
  normalizeAthleteName,
  validateAthleteJustification,
  validateAthleteName,
} from "@/features/athletes/validation";

const idle: AthleteFormState = { kind: "idle" };

export function AthleteForm({
  championshipId,
  athlete,
}: {
  championshipId: string;
  athlete?: ChampionshipAthlete;
}) {
  const editing = Boolean(athlete);
  const action = athlete
    ? updateAthleteAction.bind(null, championshipId, athlete.id)
    : createAthleteAction.bind(null, championshipId);
  const [state, formAction, pending] = useActionState(action, idle);
  const [fullName, setFullName] = useState(athlete?.fullName ?? "");
  const [justification, setJustification] = useState("");
  const [version, setVersion] = useState(athlete?.version ?? 0);
  const [baseName, setBaseName] = useState(athlete?.fullName ?? "");
  const [reviewedConflict, setReviewedConflict] = useState(false);
  const effectiveChange =
    !editing ||
    normalizeAthleteName(fullName) !== normalizeAthleteName(baseName);
  const nameError = fullName ? validateAthleteName(fullName) : null;
  const justificationError = justification
    ? validateAthleteJustification(justification)
    : effectiveChange
      ? "Informe uma justificativa."
      : null;
  const listHref = `/championships/${encodeURIComponent(championshipId)}/athletes`;

  useEffect(() => {
    if (
      state.kind === "invalid" ||
      state.kind === "error" ||
      state.kind === "conflict"
    ) {
      setFullName(state.values.fullName);
      setJustification(state.values.justification);
    }
    if (state.kind === "conflict") setReviewedConflict(false);
    if (state.kind === "created" || state.kind === "saved") {
      setFullName(state.athlete.fullName);
      setBaseName(state.athlete.fullName);
      setVersion(state.athlete.version);
      setJustification("");
      setReviewedConflict(false);
    }
  }, [state]);

  function reviewCurrentVersion() {
    if (state.kind !== "conflict" || !state.currentAthlete) return;
    setVersion(state.currentAthlete.version);
    setBaseName(state.currentAthlete.fullName);
    setReviewedConflict(true);
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <Link
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        href={
          athlete ? `${listHref}/${encodeURIComponent(athlete.id)}` : listHref
        }
      >
        <ArrowLeft aria-hidden="true" className="size-5" />
        {athlete ? "Voltar para detalhes da atleta" : "Voltar para atletas"}
      </Link>
      <header className="space-y-2">
        <p className="font-mono text-xs tracking-wide text-on-surface-variant">
          ATLETAS DO CAMPEONATO
        </p>
        <h1 className="font-heading text-3xl leading-tight font-bold text-on-surface">
          {athlete ? "Editar atleta" : "Cadastrar atleta"}
        </h1>
        <p className="text-sm leading-6 text-on-surface-variant">
          O cadastro é interno ao campeonato. O nome será normalizado ao salvar.
        </p>
      </header>

      {state.kind === "created" || state.kind === "saved" ? (
        <div
          className="rounded-lg border border-primary/30 bg-lime-accent-container p-4 text-on-lime-accent-container"
          role="status"
        >
          <p className="flex items-center gap-2 font-semibold">
            <CircleCheck aria-hidden="true" className="size-5" />
            {state.message}
          </p>
          <Link
            className="mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            href={`${listHref}/${encodeURIComponent(state.athlete.id)}`}
          >
            Ver cadastro
          </Link>
        </div>
      ) : null}

      {state.kind === "invalid" || state.kind === "error" ? (
        <div
          className="rounded-lg border border-destructive/30 bg-error-container p-4 text-on-error-container"
          role="alert"
        >
          <p className="flex items-center gap-2 font-semibold">
            <CircleAlert aria-hidden="true" className="size-5" />
            Não foi possível salvar o cadastro
          </p>
          <p className="mt-2 text-sm leading-6">{state.message}</p>
        </div>
      ) : null}

      {state.kind === "duplicate" ? (
        <section
          aria-labelledby="duplicate-athlete-title"
          className="space-y-3 rounded-lg border border-warning/50 bg-warning-container p-4 text-on-warning-container"
          role="alert"
        >
          <div>
            <h2 className="font-semibold" id="duplicate-athlete-title">
              Possível cadastro duplicado
            </h2>
            <p className="mt-1 text-sm leading-6">{state.message}</p>
          </div>
          {state.candidates.length > 0 ? (
            <ul className="divide-y divide-warning/30 rounded-md border border-warning/40 bg-surface-container-lowest text-on-surface">
              {state.candidates.map((candidate) => (
                <li
                  className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                  key={candidate.id}
                >
                  <span className="break-words font-semibold">
                    {candidate.fullName}
                  </span>
                  <Link
                    className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                    href={`${listHref}/${encodeURIComponent(candidate.id)}`}
                  >
                    Utilizar cadastro existente
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">Nenhum cadastro disponível para seleção.</p>
          )}
          <p className="text-xs leading-5">
            A confirmação cria um registro separado; nomes equivalentes não são
            mesclados.
          </p>
        </section>
      ) : null}

      {state.kind === "conflict" ? (
        <div
          className="rounded-lg border border-warning bg-warning-container p-4 text-on-warning-container"
          role="alert"
        >
          <p className="font-semibold">Conflito de versão</p>
          <p className="mt-2 text-sm leading-6">{state.message}</p>
          {state.currentAthlete ? (
            <p className="mt-2 text-sm">
              Nome atual: <strong>{state.currentAthlete.fullName}</strong> ·
              versão {state.currentAthlete.version}
            </p>
          ) : null}
          {state.currentAthlete && !reviewedConflict ? (
            <button
              className="mt-3 inline-flex min-h-11 items-center rounded-md border border-current px-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              onClick={reviewCurrentVersion}
              type="button"
            >
              Manter minha edição e usar a versão atual
            </button>
          ) : null}
          {reviewedConflict ? (
            <p className="mt-2 text-xs">
              Revise os dados e envie novamente somente se ainda desejar a
              alteração. Nada foi reenviado automaticamente.
            </p>
          ) : null}
        </div>
      ) : null}

      <form
        action={formAction}
        className="space-y-5 rounded-lg border border-border bg-surface-container-lowest p-4 sm:p-6"
      >
        {editing ? (
          <input name="version" type="hidden" value={version} />
        ) : null}
        {editing ? (
          <input name="originalName" type="hidden" value={baseName} />
        ) : null}
        <div className="space-y-2">
          <label
            className="text-sm font-semibold text-on-surface"
            htmlFor="athlete-full-name"
          >
            Nome completo <span aria-hidden="true">*</span>
          </label>
          <input
            aria-describedby="athlete-name-help athlete-name-count"
            aria-invalid={Boolean(nameError)}
            autoComplete="off"
            className="min-h-12 w-full rounded-md border border-border bg-surface-container-lowest px-3 text-base text-on-surface outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            id="athlete-full-name"
            name="fullName"
            onChange={(event) => setFullName(event.target.value)}
            required
            value={fullName}
          />
          <p
            className="text-xs leading-5 text-on-surface-variant"
            id="athlete-name-help"
          >
            Informe de 2 a 120 pontos de código Unicode após a normalização.
          </p>
          <p
            aria-live="polite"
            className="text-right font-mono text-xs text-on-surface-variant"
            id="athlete-name-count"
          >
            {athleteNameLength(fullName)} / 120
          </p>
          {nameError ? (
            <p className="text-sm text-on-error-container" role="alert">
              {nameError}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <label
            className="text-sm font-semibold text-on-surface"
            htmlFor="athlete-justification"
          >
            Justificativa{" "}
            {effectiveChange ? (
              <span aria-hidden="true">*</span>
            ) : (
              "(opcional se não houver alteração)"
            )}
          </label>
          <textarea
            aria-describedby="athlete-justification-help athlete-justification-count"
            aria-invalid={Boolean(justificationError)}
            className="min-h-28 w-full resize-y rounded-md border border-border bg-surface-container-lowest px-3 py-3 text-sm leading-6 text-on-surface outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            id="athlete-justification"
            name="justification"
            onChange={(event) => setJustification(event.target.value)}
            required={effectiveChange}
            value={justification}
          />
          <p
            className="text-xs leading-5 text-on-surface-variant"
            id="athlete-justification-help"
          >
            O motivo da alteração será guardado no registro de auditoria. Até
            500 caracteres.
          </p>
          <p
            aria-live="polite"
            className="text-right font-mono text-xs text-on-surface-variant"
            id="athlete-justification-count"
          >
            {Array.from(justification).length} / 500
          </p>
          {justificationError ? (
            <p className="text-sm text-on-error-container" role="alert">
              {justificationError}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Link
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border px-5 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={
              athlete
                ? `${listHref}/${encodeURIComponent(athlete.id)}`
                : listHref
            }
          >
            Cancelar
          </Link>
          {state.kind === "duplicate" ? (
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-primary px-5 text-sm font-semibold text-primary hover:bg-lime-accent-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
              disabled={
                pending || Boolean(nameError) || Boolean(justificationError)
              }
              name="confirmEquivalentName"
              type="submit"
              value="true"
            >
              Confirmar que é outra atleta
            </button>
          ) : null}
          <button
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-60"
            disabled={
              pending ||
              Boolean(nameError) ||
              Boolean(justificationError) ||
              !fullName
            }
            type="submit"
          >
            <Save aria-hidden="true" className="size-4" />
            {pending
              ? "Salvando…"
              : athlete
                ? "Salvar alterações"
                : "Cadastrar atleta"}
          </button>
        </div>
      </form>
    </div>
  );
}
