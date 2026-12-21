"use client";

import { ArrowLeft, CircleAlert, CircleCheck, Save } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import type { ChampionshipCategory } from "@/features/categories/types";
import {
  categoryNameLength,
  normalizeCategoryName,
  validateCategoryName,
} from "@/features/categories/validation";
import {
  type CategoryFormState,
  createCategoryAction,
  updateCategoryAction,
} from "../server/actions";

const idle: CategoryFormState = { kind: "idle" };

export function CategoryForm({
  championshipId,
  category,
}: {
  championshipId: string;
  category?: ChampionshipCategory;
}) {
  const editing = Boolean(category);
  const action = category
    ? updateCategoryAction.bind(null, championshipId, category.id)
    : createCategoryAction.bind(null, championshipId);
  const [state, formAction, pending] = useActionState(action, idle);
  const [name, setName] = useState(category?.name ?? "");
  const [justification, setJustification] = useState("");
  const [version, setVersion] = useState(category?.version ?? 0);
  const [baseName, setBaseName] = useState(category?.name ?? "");
  const [reviewedConflict, setReviewedConflict] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (state.kind === "created" || state.kind === "saved") {
      setName(state.category.name);
      setBaseName(state.category.name);
      setVersion(state.category.version);
      setJustification("");
      setReviewedConflict(false);
    } else if (state.kind === "conflict") {
      setReviewedConflict(false);
    } else if (state.kind === "invalid" || state.kind === "error") {
      setName(state.values.name);
      setJustification(state.values.justification);
      setVersion(state.values.version);
    }
  }, [state]);

  const isNoOp =
    editing && normalizeCategoryName(name) === normalizeCategoryName(baseName);
  const nameError = name ? validateCategoryName(name) : null;
  const justificationError = justification
    ? Array.from(justification.trim()).length > 500
      ? "A justificativa deve ter até 500 caracteres."
      : null
    : !isNoOp
      ? "Informe uma justificativa."
      : null;
  const submittedVersion =
    state.kind === "saved" ? state.category.version : version;
  const canSubmit = !nameError && !justificationError && Boolean(name.trim());

  function acceptCurrentVersion() {
    if (state.kind !== "conflict" || !state.currentCategory) return;
    setVersion(state.currentCategory.version);
    setBaseName(state.currentCategory.name);
    setReviewedConflict(true);
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <Link
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        href={`/championships/${encodeURIComponent(championshipId)}/categories`}
      >
        <ArrowLeft aria-hidden="true" className="size-5" />
        Voltar para categorias
      </Link>
      <header className="space-y-2">
        <p className="font-mono text-xs tracking-wide text-on-surface-variant">
          {category?.name ?? "CATEGORIAS DO CAMPEONATO"}
        </p>
        <h1 className="font-heading text-3xl leading-tight font-bold text-on-surface">
          {editing ? "Editar categoria" : "Nova categoria"}
        </h1>
        <p className="text-sm leading-6 text-on-surface-variant">
          O nome é normalizado ao salvar. Não é possível remover categorias com
          registros vinculados.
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
            href={`/championships/${encodeURIComponent(championshipId)}/categories`}
          >
            Ver categorias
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
            Não foi possível salvar a categoria
          </p>
          <p className="mt-2 text-sm leading-6">{state.message}</p>
        </div>
      ) : null}

      {state.kind === "conflict" ? (
        <div
          className="rounded-lg border border-warning bg-warning-container p-4 text-on-warning-container"
          role="alert"
        >
          <p className="font-semibold">A categoria foi alterada</p>
          <p className="mt-2 text-sm leading-6">{state.message}</p>
          {state.currentCategory ? (
            <p className="mt-2 text-sm">
              Nome atual: <strong>{state.currentCategory.name}</strong> · versão{" "}
              {state.currentCategory.version}
            </p>
          ) : null}
          {state.currentCategory && !reviewedConflict ? (
            <button
              className="mt-3 inline-flex min-h-11 items-center rounded-md border border-current px-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              onClick={acceptCurrentVersion}
              type="button"
            >
              Manter minha edição e usar a versão atual
            </button>
          ) : null}
          {reviewedConflict ? (
            <p className="mt-2 text-xs">
              Revise o nome atual e envie novamente apenas se ainda desejar sua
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
        <input name="version" type="hidden" value={submittedVersion} />
        {editing ? (
          <input name="originalName" type="hidden" value={baseName} />
        ) : null}
        <div className="space-y-2">
          <label
            className="text-sm font-semibold text-on-surface"
            htmlFor="category-name"
          >
            Nome da categoria <span aria-hidden="true">*</span>
          </label>
          <input
            aria-describedby="category-name-help category-name-count category-name-error"
            aria-invalid={Boolean(nameError)}
            autoComplete="off"
            className="min-h-12 w-full rounded-md border border-border bg-surface-container-lowest px-3 text-base text-on-surface outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            id="category-name"
            name="name"
            onChange={(event) => setName(event.target.value)}
            required
            type="text"
            value={name}
          />
          <p
            className="text-xs leading-5 text-on-surface-variant"
            id="category-name-help"
          >
            De 2 a 60 caracteres depois de remover espaços extras.
          </p>
          <p
            className="text-right font-mono text-xs text-on-surface-variant"
            id="category-name-count"
          >
            {categoryNameLength(name)} / 60
          </p>
          {nameError ? (
            <p
              className="text-sm text-on-error-container"
              id="category-name-error"
              role="alert"
            >
              {nameError}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <label
            className="text-sm font-semibold text-on-surface"
            htmlFor="category-justification"
          >
            Justificativa {isNoOp ? "(opcional se não houver alteração)" : "*"}
          </label>
          <textarea
            aria-describedby="category-justification-help category-justification-count category-justification-error"
            aria-invalid={Boolean(justificationError)}
            className="min-h-28 w-full resize-y rounded-md border border-border bg-surface-container-lowest px-3 py-3 text-sm leading-6 text-on-surface outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            id="category-justification"
            maxLength={500}
            name="justification"
            onChange={(event) => setJustification(event.target.value)}
            required={!isNoOp}
            value={justification}
          />
          <p
            className="text-xs leading-5 text-on-surface-variant"
            id="category-justification-help"
          >
            {isNoOp
              ? "Uma alteração sem mudança não gera nova auditoria."
              : "A justificativa é registrada junto à alteração efetiva (até 500 caracteres)."}
          </p>
          <p
            className="text-right font-mono text-xs text-on-surface-variant"
            id="category-justification-count"
          >
            {Array.from(justification).length} / 500
          </p>
          {justificationError ? (
            <p
              className="text-sm text-on-error-container"
              id="category-justification-error"
              role="alert"
            >
              {justificationError}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Link
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border px-5 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={`/championships/${encodeURIComponent(championshipId)}/categories`}
          >
            Cancelar
          </Link>
          <button
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-60"
            disabled={
              pending ||
              !canSubmit ||
              (state.kind === "conflict" && !reviewedConflict)
            }
            type="submit"
          >
            <Save aria-hidden="true" className="size-4" />
            {pending
              ? "Salvando…"
              : editing
                ? "Salvar categoria"
                : "Criar categoria"}
          </button>
        </div>
      </form>
    </div>
  );
}
