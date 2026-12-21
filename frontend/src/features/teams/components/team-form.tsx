"use client";

import { ArrowLeft, CircleAlert, CircleCheck, Save } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import type { ChampionshipCategory } from "@/features/categories/types";
import {
  createTeamAction,
  type TeamFormState,
  updateTeamAction,
} from "@/features/teams/server/actions";
import type { ChampionshipTeam } from "@/features/teams/types";
import {
  normalizeTeamName,
  teamNameLength,
  validateTeamJustification,
  validateTeamName,
} from "@/features/teams/validation";

const idle: TeamFormState = { kind: "idle" };

export function TeamForm({
  championshipId,
  categories,
  selectedCategoryId,
  team,
}: {
  championshipId: string;
  categories: ChampionshipCategory[];
  selectedCategoryId?: string;
  team?: ChampionshipTeam;
}) {
  const editing = Boolean(team);
  const action = team
    ? updateTeamAction.bind(null, championshipId, team.categoryId, team.id)
    : createTeamAction.bind(null, championshipId);
  const [state, formAction, pending] = useActionState(action, idle);
  const [name, setName] = useState(team?.name ?? "");
  const [categoryId, setCategoryId] = useState(
    team?.categoryId ?? selectedCategoryId ?? "",
  );
  const [justification, setJustification] = useState("");
  const [version, setVersion] = useState(team?.version ?? 0);
  const [baseName, setBaseName] = useState(team?.name ?? "");
  const [reviewedConflict, setReviewedConflict] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const input = nameInputRef.current;
    if (!input) return;
    const updateName = () => setName(input.value);
    input.addEventListener("input", updateName);
    setHydrated(true);
    return () => input.removeEventListener("input", updateName);
  }, []);
  useEffect(() => {
    if (state.kind === "created" || state.kind === "saved") {
      setName(state.team.name);
      if (nameInputRef.current) nameInputRef.current.value = state.team.name;
      setBaseName(state.team.name);
      setVersion(state.team.version);
      setJustification("");
      setReviewedConflict(false);
    } else if (state.kind === "conflict") {
      setReviewedConflict(false);
      setName(state.values.name);
      if (nameInputRef.current) nameInputRef.current.value = state.values.name;
      setJustification(state.values.justification);
    } else if (state.kind === "invalid" || state.kind === "error") {
      setName(state.values.name);
      if (nameInputRef.current) nameInputRef.current.value = state.values.name;
      setCategoryId(state.values.categoryId);
      setJustification(state.values.justification);
      setVersion(state.values.version);
    }
  }, [state]);

  const isNoOp =
    editing && normalizeTeamName(name) === normalizeTeamName(baseName);
  const nameError = name ? validateTeamName(name) : null;
  const justificationError = justification
    ? validateTeamJustification(justification)
    : !isNoOp
      ? "Informe uma justificativa."
      : null;
  const listHref = team
    ? `/championships/${encodeURIComponent(championshipId)}/teams?categoryId=${encodeURIComponent(team.categoryId)}`
    : categoryId
      ? `/championships/${encodeURIComponent(championshipId)}/teams?categoryId=${encodeURIComponent(categoryId)}`
      : `/championships/${encodeURIComponent(championshipId)}/teams`;

  function reviewCurrentVersion() {
    if (state.kind !== "conflict" || !state.currentTeam) return;
    setVersion(state.currentTeam.version);
    setBaseName(state.currentTeam.name);
    setReviewedConflict(true);
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <Link
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        href={listHref}
      >
        <ArrowLeft aria-hidden="true" className="size-5" />
        Voltar para equipes
      </Link>
      <header className="space-y-2">
        <p className="font-mono text-xs tracking-wide text-on-surface-variant">
          EQUIPES DO CAMPEONATO
        </p>
        <h1 className="font-heading text-3xl leading-tight font-bold text-on-surface">
          {editing ? "Editar equipe" : "Nova equipe"}
        </h1>
        <p className="text-sm leading-6 text-on-surface-variant">
          O nome será normalizado ao salvar. A categoria não pode ser alterada
          depois do cadastro.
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
            href={listHref}
          >
            Ver equipes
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
            Não foi possível salvar a equipe
          </p>
          <p className="mt-2 text-sm leading-6">{state.message}</p>
        </div>
      ) : null}

      {state.kind === "conflict" ? (
        <div
          className="rounded-lg border border-warning bg-warning-container p-4 text-on-warning-container"
          role="alert"
        >
          <p className="font-semibold">Conflito de versão</p>
          <p className="mt-2 text-sm leading-6">{state.message}</p>
          {state.currentTeam ? (
            <p className="mt-2 text-sm">
              Nome atual: <strong>{state.currentTeam.name}</strong> · versão{" "}
              {state.currentTeam.version}
            </p>
          ) : null}
          {state.currentTeam && !reviewedConflict ? (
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
        data-hydrated={hydrated}
      >
        {editing ? (
          <input
            name="version"
            type="hidden"
            value={state.kind === "saved" ? state.team.version : version}
          />
        ) : null}
        {editing ? (
          <input
            name="categoryId"
            type="hidden"
            value={team?.categoryId ?? categoryId}
          />
        ) : null}
        {editing ? (
          <input name="originalName" type="hidden" value={baseName} />
        ) : null}

        <div className="space-y-2">
          <label
            className="text-sm font-semibold text-on-surface"
            htmlFor="team-name"
          >
            Nome da equipe <span aria-hidden="true">*</span>
          </label>
          <input
            aria-describedby="team-name-help team-name-count team-name-error"
            aria-invalid={Boolean(nameError)}
            autoComplete="off"
            className="min-h-12 w-full rounded-md border border-border bg-surface-container-lowest px-3 text-base text-on-surface outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            defaultValue={team?.name ?? ""}
            id="team-name"
            maxLength={100}
            minLength={2}
            name="name"
            required
            ref={nameInputRef}
            type="text"
          />
          <p
            className="text-xs leading-5 text-on-surface-variant"
            id="team-name-help"
          >
            Informe de 2 a 100 caracteres após a normalização.
          </p>
          <p
            className="text-right font-mono text-xs text-on-surface-variant"
            id="team-name-count"
          >
            {teamNameLength(name)} / 100
          </p>
          {nameError ? (
            <p
              className="text-sm text-on-error-container"
              id="team-name-error"
              role="alert"
            >
              {nameError}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <label
            className="text-sm font-semibold text-on-surface"
            htmlFor="team-category"
          >
            Categoria <span aria-hidden="true">*</span>
          </label>
          {editing ? (
            <div
              className="flex min-h-12 items-center rounded-md border border-border bg-surface-container-low px-3 text-sm text-on-surface"
              id="team-category"
            >
              {categories.find((item) => item.id === team?.categoryId)?.name ??
                "Categoria indisponível"}
            </div>
          ) : (
            <select
              aria-describedby="team-category-help"
              className="min-h-12 w-full rounded-md border border-border bg-surface-container-lowest px-3 text-base text-on-surface outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
              id="team-category"
              name="categoryId"
              onChange={(event) => setCategoryId(event.target.value)}
              required
              value={categoryId}
            >
              <option value="">Selecione uma categoria</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          )}
          <p
            className="text-xs leading-5 text-on-surface-variant"
            id="team-category-help"
          >
            {editing
              ? "Categoria somente leitura: transferências não estão disponíveis nesta versão."
              : "Selecione uma categoria do campeonato."}
          </p>
        </div>

        <div className="space-y-2">
          <label
            className="text-sm font-semibold text-on-surface"
            htmlFor="team-justification"
          >
            Justificativa {isNoOp ? "(opcional se não houver alteração)" : "*"}
          </label>
          <textarea
            aria-describedby="team-justification-help team-justification-count team-justification-error"
            aria-invalid={Boolean(justificationError)}
            className="min-h-28 w-full resize-y rounded-md border border-border bg-surface-container-lowest px-3 py-3 text-sm leading-6 text-on-surface outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            id="team-justification"
            maxLength={500}
            name="justification"
            onChange={(event) => setJustification(event.target.value)}
            required={!isNoOp}
            value={justification}
          />
          <p
            className="text-xs leading-5 text-on-surface-variant"
            id="team-justification-help"
          >
            {isNoOp
              ? "Uma alteração sem mudança não gera nova auditoria."
              : "O motivo será registrado junto à alteração efetiva (até 500 caracteres)."}
          </p>
          <p
            className="text-right font-mono text-xs text-on-surface-variant"
            id="team-justification-count"
            aria-live="polite"
          >
            {Array.from(justification).length} / 500
          </p>
          {justificationError ? (
            <p
              className="text-sm text-on-error-container"
              id="team-justification-error"
              role="alert"
            >
              {justificationError}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Link
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border px-5 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={listHref}
          >
            Cancelar
          </Link>
          <button
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-60"
            disabled={
              pending || (state.kind === "conflict" && !reviewedConflict)
            }
            type="submit"
          >
            <Save aria-hidden="true" className="size-4" />
            {pending ? "Salvando…" : editing ? "Salvar equipe" : "Criar equipe"}
          </button>
        </div>
      </form>
    </div>
  );
}
