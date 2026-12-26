"use client";

import {
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  Eye,
  Pencil,
  PersonStanding,
  Tag,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import {
  refreshCollaboratorPermissionsAction,
  updateCollaboratorPermissionsAction,
} from "@/features/collaboration/server/permission-actions";
import type { ChampionshipMember } from "@/features/collaboration/types";

const initial = (version: number) => ({ kind: "idle" as const, version });

export function PermissionForm({
  championshipId,
  member,
}: {
  championshipId: string;
  member: ChampionshipMember;
}) {
  const action = updateCollaboratorPermissionsAction.bind(
    null,
    championshipId,
    member.userId,
  );
  const [state, formAction, pending] = useActionState(
    action,
    initial(member.version),
  );
  const [version, setVersion] = useState(member.version);
  const [editChampionship, setEditChampionship] = useState(
    member.permissions.includes("EDIT_CHAMPIONSHIP"),
  );
  const [manageCategories, setManageCategories] = useState(
    member.permissions.includes("MANAGE_CATEGORIES"),
  );
  const [manageTeams, setManageTeams] = useState(
    member.permissions.includes("MANAGE_TEAMS"),
  );
  const [manageAthletes, setManageAthletes] = useState(
    member.permissions.includes("MANAGE_ATHLETES"),
  );
  const [justification, setJustification] = useState("");
  const [reviewedConflict, setReviewedConflict] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const conflict = state.kind === "conflict";

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (state.kind === "saved") {
      setVersion(state.version);
      setEditChampionship(
        state.member.permissions.includes("EDIT_CHAMPIONSHIP"),
      );
      setManageCategories(
        state.member.permissions.includes("MANAGE_CATEGORIES"),
      );
      setManageTeams(state.member.permissions.includes("MANAGE_TEAMS"));
      setManageAthletes(state.member.permissions.includes("MANAGE_ATHLETES"));
      setJustification("");
      setReviewedConflict(false);
    } else if (state.kind === "conflict") {
      setReviewedConflict(false);
    }
  }, [state]);

  async function reviewCurrentState() {
    const current = await refreshCollaboratorPermissionsAction(
      championshipId,
      member.userId,
    );
    if (!current) return;
    setVersion(current.version);
    setEditChampionship(current.permissions.includes("EDIT_CHAMPIONSHIP"));
    setManageCategories(current.permissions.includes("MANAGE_CATEGORIES"));
    setManageTeams(current.permissions.includes("MANAGE_TEAMS"));
    setManageAthletes(current.permissions.includes("MANAGE_ATHLETES"));
    setReviewedConflict(true);
  }

  if (member.role !== "COLLABORATOR") {
    return (
      <div
        className="rounded-lg border border-border bg-surface-container-lowest p-5"
        role="status"
      >
        <h1 className="font-heading text-2xl font-bold text-on-surface">
          Permissões indisponíveis
        </h1>
        <p className="mt-2 text-sm leading-6 text-on-surface-variant">
          A associação da proprietária não pode ser configurada como
          colaboradora.
        </p>
        <Link
          className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
          href={`/championships/${championshipId}/collaborators`}
        >
          Voltar para organizadoras
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <Link
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        href={`/championships/${championshipId}/collaborators`}
      >
        <ArrowLeft aria-hidden="true" className="size-5" />
        Voltar para organizadoras
      </Link>
      <header className="space-y-2">
        <p className="font-mono text-xs tracking-wide text-on-surface-variant">
          COLABORAÇÃO
        </p>
        <h1 className="font-heading text-3xl leading-tight font-bold text-on-surface">
          Editar permissões
        </h1>
        <p className="break-all font-mono text-xs text-on-surface-variant">
          {member.userId}
        </p>
      </header>

      {state.kind === "saved" ? (
        <div
          className="rounded-lg border border-primary/30 bg-lime-accent-container p-4 text-on-lime-accent-container"
          role="status"
        >
          <p className="flex items-center gap-2 font-semibold">
            <CircleCheck aria-hidden="true" className="size-5" />
            {state.message}
          </p>
        </div>
      ) : null}
      {state.kind === "invalid" || state.kind === "error" ? (
        <div
          className="rounded-lg border border-destructive/30 bg-error-container p-4 text-on-error-container"
          role="alert"
        >
          <p className="flex items-center gap-2 font-semibold">
            <CircleAlert aria-hidden="true" className="size-5" />
            Não foi possível salvar
          </p>
          <p className="mt-2 text-sm leading-6">{state.message}</p>
        </div>
      ) : null}
      {conflict ? (
        <div
          className="rounded-lg border border-warning bg-warning-container p-4 text-on-warning-container"
          role="alert"
        >
          <p className="font-semibold">Conflito de versão</p>
          <p className="mt-2 text-sm leading-6">{state.message}</p>
          {state.currentMember ? (
            <p className="mt-2 text-sm">
              Permissões atuais:{" "}
              {[
                state.currentMember.permissions.includes("EDIT_CHAMPIONSHIP")
                  ? "edição do campeonato"
                  : null,
                state.currentMember.permissions.includes("MANAGE_CATEGORIES")
                  ? "gestão de categorias"
                  : null,
                state.currentMember.permissions.includes("MANAGE_TEAMS")
                  ? "gestão de equipes"
                  : null,
                state.currentMember.permissions.includes("MANAGE_ATHLETES")
                  ? "gestão de atletas e elencos"
                  : null,
              ]
                .filter(Boolean)
                .join(", ") || "somente leitura"}{" "}
              · versão {state.currentMember.version}
            </p>
          ) : null}
          <button
            className="mt-3 inline-flex min-h-11 items-center rounded-md border border-current px-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            onClick={() => void reviewCurrentState()}
            type="button"
          >
            Revisar estado atual
          </button>
          {reviewedConflict ? (
            <p className="mt-2 text-xs">
              Confira a permissão selecionada e salve novamente somente se ainda
              desejar essa alteração.
            </p>
          ) : null}
        </div>
      ) : null}

      <form
        action={formAction}
        className="space-y-5 rounded-lg border border-border bg-surface-container-lowest p-4 sm:p-6"
        data-hydrated={hydrated}
      >
        <input name="version" type="hidden" value={version} />
        <fieldset className="space-y-3">
          <legend className="font-heading text-xl font-bold text-on-surface">
            Permissões da colaboradora
          </legend>
          <label className="flex min-h-16 cursor-not-allowed items-start gap-3 rounded-md border border-border bg-surface-container-low p-4">
            <input
              checked
              className="mt-1 size-5 accent-primary"
              disabled
              type="checkbox"
            />
            <span>
              <span className="flex items-center gap-2 font-semibold text-on-surface">
                <Eye aria-hidden="true" className="size-4" />
                Visualizar campeonato
              </span>
              <span className="mt-1 block text-sm leading-5 text-on-surface-variant">
                Permissão obrigatória para todas as colaboradoras.
              </span>
            </span>
          </label>
          <label className="flex min-h-16 cursor-pointer items-start gap-3 rounded-md border border-border p-4 hover:bg-surface-container-low">
            <input
              checked={editChampionship}
              className="mt-1 size-5 accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              name="editChampionship"
              onChange={(event) => setEditChampionship(event.target.checked)}
              type="checkbox"
            />
            <span>
              <span className="flex items-center gap-2 font-semibold text-on-surface">
                <Pencil aria-hidden="true" className="size-4" />
                Editar informações do campeonato
              </span>
              <span className="mt-1 block text-sm leading-5 text-on-surface-variant">
                Permite alterar nome, descrição, datas, local e fuso horário.
              </span>
            </span>
          </label>
          <label className="flex min-h-16 cursor-pointer items-start gap-3 rounded-md border border-border p-4 hover:bg-surface-container-low">
            <input
              checked={manageTeams}
              className="mt-1 size-5 accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              name="manageTeams"
              onChange={(event) => setManageTeams(event.target.checked)}
              type="checkbox"
            />
            <span>
              <span className="flex items-center gap-2 font-semibold text-on-surface">
                <UsersRound aria-hidden="true" className="size-4" />
                Gerenciar equipes
              </span>
              <span className="mt-1 block text-sm leading-5 text-on-surface-variant">
                Permite cadastrar, editar e remover equipes vinculadas às
                categorias.
              </span>
            </span>
          </label>
          <label className="flex min-h-16 cursor-pointer items-start gap-3 rounded-md border border-border p-4 hover:bg-surface-container-low">
            <input
              checked={manageCategories}
              className="mt-1 size-5 accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              name="manageCategories"
              onChange={(event) => setManageCategories(event.target.checked)}
              type="checkbox"
            />
            <span>
              <span className="flex items-center gap-2 font-semibold text-on-surface">
                <Tag aria-hidden="true" className="size-4" />
                Gerenciar categorias
              </span>
              <span className="mt-1 block text-sm leading-5 text-on-surface-variant">
                Permite criar, editar e remover categorias deste campeonato.
              </span>
            </span>
          </label>
          <label className="flex min-h-16 cursor-pointer items-start gap-3 rounded-md border border-border p-4 hover:bg-surface-container-low">
            <input
              checked={manageAthletes}
              className="mt-1 size-5 accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              name="manageAthletes"
              onChange={(event) => setManageAthletes(event.target.checked)}
              type="checkbox"
            />
            <span>
              <span className="flex items-center gap-2 font-semibold text-on-surface">
                <PersonStanding aria-hidden="true" className="size-4" />
                Gerenciar atletas e elencos
              </span>
              <span className="mt-1 block text-sm leading-5 text-on-surface-variant">
                Permite cadastrar atletas e administrar seus vínculos com
                equipes.
              </span>
            </span>
          </label>
        </fieldset>
        <div className="space-y-2">
          <label
            className="text-sm font-semibold text-on-surface"
            htmlFor="justification"
          >
            Justificativa *
          </label>
          <textarea
            className="min-h-28 w-full resize-y rounded-md border border-border bg-surface-container-lowest px-3 py-3 text-sm leading-6 text-on-surface outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            id="justification"
            maxLength={500}
            name="justification"
            onChange={(event) => setJustification(event.target.value)}
            required
            value={justification}
            aria-describedby="justification-help justification-count"
          />
          <p
            className="text-xs leading-5 text-on-surface-variant"
            id="justification-help"
          >
            Informe o motivo da concessão ou revogação.
          </p>
          <p
            className="text-right font-mono text-xs text-on-surface-variant"
            id="justification-count"
          >
            {[...justification].length} / 500
          </p>
        </div>
        <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Link
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border px-5 text-sm font-semibold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={`/championships/${championshipId}/collaborators`}
          >
            Cancelar
          </Link>
          <button
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-60"
            disabled={pending || (conflict && !reviewedConflict)}
            type="submit"
          >
            {pending ? "Salvando…" : "Salvar alterações"}
          </button>
        </div>
      </form>
    </div>
  );
}
