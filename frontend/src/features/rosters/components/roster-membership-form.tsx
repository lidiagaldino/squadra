"use client";

import {
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  Save,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import {
  type RosterFormState,
  transferRosterMembershipAction,
  updateRosterMembershipAction,
} from "@/features/rosters/server/actions";
import type { RosterMembership } from "@/features/rosters/types";
import {
  rosterShirtNumber,
  validateRosterJustification,
  validateRosterShirtNumber,
} from "@/features/rosters/validation";
import type { ChampionshipTeam } from "@/features/teams/types";

const idle: RosterFormState = { kind: "idle" };

export function RosterMembershipForm({
  mode,
  championshipId,
  categoryId,
  teamId,
  membership,
  teams,
}: {
  mode: "edit" | "transfer";
  championshipId: string;
  categoryId: string;
  teamId: string;
  membership: RosterMembership;
  teams: ChampionshipTeam[];
}) {
  const router = useRouter();
  const action =
    mode === "edit"
      ? updateRosterMembershipAction.bind(
          null,
          championshipId,
          categoryId,
          teamId,
          membership.membershipId,
        )
      : transferRosterMembershipAction.bind(
          null,
          championshipId,
          categoryId,
          teamId,
          membership.membershipId,
        );
  const [state, formAction, pending] = useActionState(action, idle);
  const [shirtNumber, setShirtNumber] = useState(
    membership.shirtNumber === null ? "" : String(membership.shirtNumber),
  );
  const [justification, setJustification] = useState("");
  const [targetTeamId, setTargetTeamId] = useState(
    teams.find((team) => team.id !== teamId)?.id ?? "",
  );
  const [version, setVersion] = useState(membership.version);
  const [reviewed, setReviewed] = useState(false);
  const listHref =
    "/championships/" +
    encodeURIComponent(championshipId) +
    "/categories/" +
    encodeURIComponent(categoryId) +
    "/teams/" +
    encodeURIComponent(teamId) +
    "/roster";

  useEffect(() => {
    if (state.kind === "saved") {
      const destination =
        mode === "transfer" && state.membership?.teamId
          ? "/championships/" +
            encodeURIComponent(championshipId) +
            "/categories/" +
            encodeURIComponent(categoryId) +
            "/teams/" +
            encodeURIComponent(state.membership.teamId) +
            "/roster"
          : listHref;
      router.push(destination);
    } else if (
      state.kind === "invalid" ||
      state.kind === "error" ||
      state.kind === "conflict"
    ) {
      setShirtNumber(state.values.shirtNumber);
      setJustification(state.values.justification);
      if (state.values.targetTeamId) setTargetTeamId(state.values.targetTeamId);
      if (state.kind === "conflict") setReviewed(false);
    }
  }, [championshipId, categoryId, listHref, mode, router, state]);

  const numberError = shirtNumber
    ? validateRosterShirtNumber(shirtNumber)
    : null;
  const effectiveNumberChange =
    rosterShirtNumber(shirtNumber) !== membership.shirtNumber;
  const reasonError = justification
    ? validateRosterJustification(justification)
    : effectiveNumberChange
      ? "Informe uma justificativa."
      : null;
  const current = state.kind === "conflict" ? state.currentMembership : null;

  function reviewVersion() {
    if (!current) return;
    setVersion(current.version);
    setReviewed(true);
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <Link
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        href={listHref}
      >
        <ArrowLeft aria-hidden="true" className="size-5" />
        Voltar ao elenco
      </Link>
      <header className="space-y-2">
        <p className="font-mono text-xs tracking-wide text-on-surface-variant">
          ELENCO DO CAMPEONATO
        </p>
        <h1 className="font-heading text-3xl font-bold text-on-surface">
          {mode === "edit" ? "Editar camisa" : "Transferir atleta"}
        </h1>
        <p className="text-sm leading-6 text-on-surface-variant">
          {membership.fullName} · vínculo atual com camisa{" "}
          {membership.shirtNumber === null
            ? "não atribuída"
            : membership.shirtNumber}
        </p>
      </header>
      {state.kind === "saved" ? (
        <div
          className="rounded-lg bg-lime-accent-container p-4 text-on-lime-accent-container"
          role="status"
        >
          <CircleCheck aria-hidden="true" className="mr-2 inline size-5" />
          {state.message}
        </div>
      ) : null}
      {state.kind === "invalid" || state.kind === "error" ? (
        <div
          className="rounded-lg bg-error-container p-4 text-on-error-container"
          role="alert"
        >
          <CircleAlert aria-hidden="true" className="mr-2 inline size-5" />
          {state.message}
        </div>
      ) : null}
      {state.kind === "conflict" ? (
        <section
          className="space-y-3 rounded-lg border border-warning/50 bg-warning-container p-4 text-on-warning-container"
          role="alert"
        >
          <h2 className="font-semibold">
            O vínculo mudou desde que você abriu esta tela
          </h2>
          <p className="text-sm leading-6">{state.message}</p>
          {current ? (
            <p className="text-sm">
              Dados atuais: camisa{" "}
              {current.shirtNumber === null
                ? "não atribuída"
                : current.shirtNumber}
              , versão {current.version}.
            </p>
          ) : (
            <p className="text-sm">
              Não foi possível consultar a versão atual. Recarregue a página.
            </p>
          )}
          {current && !reviewed ? (
            <button
              className="min-h-11 rounded-lg border border-warning px-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2"
              onClick={reviewVersion}
              type="button"
            >
              Manter meus valores e usar a versão atual
            </button>
          ) : null}
          {reviewed ? (
            <p className="text-xs">
              Confira os valores antes de enviar novamente. Nenhuma alteração
              foi reenviada automaticamente.
            </p>
          ) : null}
        </section>
      ) : null}
      <form
        action={formAction}
        className="space-y-5 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-6"
      >
        <input name="version" type="hidden" value={version} />
        <input
          name="originalShirtNumber"
          type="hidden"
          value={String(membership.shirtNumber)}
        />
        <div className="space-y-2">
          <label
            className="text-sm font-semibold"
            htmlFor="roster-shirt-number"
          >
            Número da camisa{" "}
            <span className="font-normal text-on-surface-variant">
              (opcional)
            </span>
          </label>
          <input
            aria-describedby={
              numberError
                ? "shirt-number-help shirt-number-error"
                : "shirt-number-help"
            }
            aria-invalid={Boolean(numberError)}
            className="min-h-12 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-base outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            id="roster-shirt-number"
            inputMode="numeric"
            max="99"
            min="0"
            name="shirtNumber"
            onChange={(event) => setShirtNumber(event.target.value)}
            type="number"
            value={shirtNumber}
          />
          <p className="text-xs text-on-surface-variant" id="shirt-number-help">
            Inteiro de 0 a 99. Deixe vazio para remover o número; 0 é válido.
          </p>
          {numberError ? (
            <p
              className="text-sm text-on-error-container"
              id="shirt-number-error"
            >
              {numberError}
            </p>
          ) : null}
        </div>
        {mode === "transfer" ? (
          <div className="space-y-3 rounded-lg bg-surface-container-low p-4">
            <div>
              <h2 className="font-semibold">
                Transferência na mesma categoria
              </h2>
              <p className="mt-1 text-sm leading-6 text-on-surface-variant">
                O vínculo anterior será preservado no histórico. A atleta
                continuará em uma única equipe nesta categoria.
              </p>
            </div>
            {teams.filter((team) => team.id !== teamId).length ? (
              <>
                <label className="text-sm font-semibold" htmlFor="target-team">
                  Equipe de destino <span aria-hidden="true">*</span>
                </label>
                <select
                  className="min-h-12 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-base outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                  id="target-team"
                  name="targetTeamId"
                  onChange={(event) => setTargetTeamId(event.target.value)}
                  value={targetTeamId}
                >
                  {teams
                    .filter((team) => team.id !== teamId)
                    .map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name}
                      </option>
                    ))}
                </select>
              </>
            ) : (
              <p className="text-sm">
                Não há outra equipe nesta categoria para receber a
                transferência.
              </p>
            )}
          </div>
        ) : null}
        <div className="space-y-2">
          <label
            className="text-sm font-semibold"
            htmlFor="roster-mutation-justification"
          >
            Justificativa{" "}
            {mode === "edit" && !effectiveNumberChange ? (
              <span className="font-normal text-on-surface-variant">
                (opcional para uma alteração sem efeito)
              </span>
            ) : (
              <span aria-hidden="true">*</span>
            )}
          </label>
          <textarea
            aria-describedby={
              reasonError
                ? "justification-count justification-error"
                : "justification-count"
            }
            aria-invalid={Boolean(reasonError)}
            className="min-h-24 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-base outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            id="roster-mutation-justification"
            name="justification"
            onChange={(event) => setJustification(event.target.value)}
            required={mode === "transfer" || effectiveNumberChange}
            rows={3}
            value={justification}
          />
          <p
            className="text-xs text-on-surface-variant"
            id="justification-count"
          >
            {Array.from(justification).length}/500 caracteres.
          </p>
          {reasonError ? (
            <p
              className="text-sm text-on-error-container"
              id="justification-error"
            >
              {reasonError}
            </p>
          ) : null}
        </div>
        <button
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 sm:w-auto"
          disabled={
            pending ||
            Boolean(numberError) ||
            Boolean(reasonError) ||
            (mode === "transfer" && !targetTeamId)
          }
          type="submit"
        >
          {mode === "transfer" ? (
            <UsersRound aria-hidden="true" className="size-4" />
          ) : (
            <Save aria-hidden="true" className="size-4" />
          )}
          {pending
            ? "Salvando…"
            : mode === "transfer"
              ? "Confirmar transferência"
              : "Salvar camisa"}
        </button>
      </form>
    </div>
  );
}
