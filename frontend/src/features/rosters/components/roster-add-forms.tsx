"use client";

import {
  CircleAlert,
  CircleCheck,
  UserPlus,
  UserRoundPlus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import type {
  ChampionshipAthlete,
  ChampionshipAthletePage,
} from "@/features/athletes/types";
import { validateAthleteName } from "@/features/athletes/validation";
import {
  addExistingRosterAthleteAction,
  createAndAddRosterAthleteAction,
  type RosterFormState,
} from "@/features/rosters/server/actions";
import {
  validateRosterJustification,
  validateRosterShirtNumber,
} from "@/features/rosters/validation";

const idle: RosterFormState = { kind: "idle" };

function Message({ state }: { state: RosterFormState }) {
  if (state.kind === "idle") return null;
  if (state.kind === "saved" || state.kind === "removed") {
    return (
      <div
        className="rounded-lg bg-lime-accent-container p-3 text-sm text-on-lime-accent-container"
        role="status"
      >
        <CircleCheck aria-hidden="true" className="mr-2 inline size-4" />
        {state.message}
      </div>
    );
  }
  if (state.kind === "duplicate") return null;
  return (
    <div
      className="rounded-lg bg-error-container p-3 text-sm text-on-error-container"
      role="alert"
    >
      <CircleAlert aria-hidden="true" className="mr-2 inline size-4" />
      {state.message}
    </div>
  );
}

function ShirtNumberField({
  value,
  onChange,
  prefix,
}: {
  value: string;
  onChange: (value: string) => void;
  prefix: string;
}) {
  const error = value ? validateRosterShirtNumber(value) : null;
  return (
    <div className="space-y-2">
      <label
        className="text-sm font-semibold"
        htmlFor={`${prefix}-shirt-number`}
      >
        Número da camisa{" "}
        <span className="font-normal text-on-surface-variant">(opcional)</span>
      </label>
      <input
        aria-describedby={
          error
            ? `${prefix}-shirt-number-help ${prefix}-shirt-number-error`
            : `${prefix}-shirt-number-help`
        }
        aria-invalid={Boolean(error)}
        className="min-h-12 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-base outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
        id={`${prefix}-shirt-number`}
        inputMode="numeric"
        max="99"
        min="0"
        name="shirtNumber"
        onChange={(event) => onChange(event.target.value)}
        type="number"
        value={value}
      />
      <p
        className="text-xs text-on-surface-variant"
        id={`${prefix}-shirt-number-help`}
      >
        Número inteiro de 0 a 99. O número 0 é válido.
      </p>
      {error ? (
        <p
          className="text-sm text-on-error-container"
          id={`${prefix}-shirt-number-error`}
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

function JustificationField({
  value,
  onChange,
  prefix,
}: {
  value: string;
  onChange: (value: string) => void;
  prefix: string;
}) {
  const error = value ? validateRosterJustification(value) : null;
  return (
    <div className="space-y-2">
      <label
        className="text-sm font-semibold"
        htmlFor={`${prefix}-roster-justification`}
      >
        Justificativa <span aria-hidden="true">*</span>
      </label>
      <textarea
        aria-describedby={
          error
            ? prefix +
              "-roster-justification-count " +
              prefix +
              "-roster-justification-error"
            : `${prefix}-roster-justification-count`
        }
        aria-invalid={Boolean(error)}
        className="min-h-24 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-base outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
        id={`${prefix}-roster-justification`}
        name="justification"
        onChange={(event) => onChange(event.target.value)}
        required
        rows={3}
        value={value}
      />
      <p
        className="text-xs text-on-surface-variant"
        id={`${prefix}-roster-justification-count`}
      >
        {Array.from(value).length}/500 caracteres.
      </p>
      {error ? (
        <p
          className="text-sm text-on-error-container"
          id={`${prefix}-roster-justification-error`}
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function AddExistingAthleteForm({
  championshipId,
  categoryId,
  teamId,
  athletes,
  selectedAthlete,
}: {
  championshipId: string;
  categoryId: string;
  teamId: string;
  athletes: ChampionshipAthletePage;
  selectedAthlete: ChampionshipAthlete | null;
}) {
  const router = useRouter();
  const action = addExistingRosterAthleteAction.bind(
    null,
    championshipId,
    categoryId,
    teamId,
  );
  const [state, formAction, pending] = useActionState(action, idle);
  const [athleteId, setAthleteId] = useState(selectedAthlete?.id ?? "");
  const [shirtNumber, setShirtNumber] = useState("");
  const [justification, setJustification] = useState("");
  const [validationMessage, setValidationMessage] = useState<string | null>(
    null,
  );
  useEffect(() => {
    setAthleteId(selectedAthlete?.id ?? "");
    setValidationMessage(null);
  }, [selectedAthlete?.id]);
  const base =
    "/championships/" +
    encodeURIComponent(championshipId) +
    "/categories/" +
    encodeURIComponent(categoryId) +
    "/teams/" +
    encodeURIComponent(teamId) +
    "/roster";
  useEffect(() => {
    if (state.kind === "saved") router.push(base);
    if (
      state.kind === "invalid" ||
      state.kind === "error" ||
      state.kind === "conflict"
    )
      setJustification(state.values.justification);
  }, [base, router, state]);
  function submit(event: React.FormEvent<HTMLFormElement>) {
    const reasonError = validateRosterJustification(justification);
    const numberError = validateRosterShirtNumber(shirtNumber);
    if (!athleteId || reasonError || numberError) {
      event.preventDefault();
      setValidationMessage(
        reasonError ?? numberError ?? "Selecione uma atleta.",
      );
    } else setValidationMessage(null);
  }
  return (
    <form
      action={formAction}
      className="space-y-5 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-6"
      onSubmit={submit}
    >
      <input name="athleteId" type="hidden" value={athleteId} />
      <h2 className="font-heading text-xl font-bold">
        Adicionar atleta cadastrada
      </h2>
      <p className="text-sm leading-6 text-on-surface-variant">
        A atleta continua registrada no campeonato. Não é criada uma segunda
        inscrição.
      </p>
      {selectedAthlete ? (
        <div className="rounded-lg bg-surface-container-low p-3 text-sm">
          <strong>{selectedAthlete.fullName}</strong>
          {selectedAthlete.currentAssociations.length ? (
            <ul className="mt-2 space-y-1 text-on-surface-variant">
              {selectedAthlete.currentAssociations.map((association) => (
                <li key={association.categoryId + association.teamId}>
                  {association.categoryName}: {association.teamName}
                  {association.shirtNumber === null
                    ? ""
                    : ` · camisa ${association.shirtNumber}`}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-on-surface-variant">
              Sem vínculo ativo com equipe.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <label className="text-sm font-semibold" htmlFor="athlete-choice">
            Atleta <span aria-hidden="true">*</span>
          </label>
          <select
            className="min-h-12 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-base outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            id="athlete-choice"
            onChange={(event) => setAthleteId(event.target.value)}
            value={athleteId}
          >
            <option value="">Selecione uma atleta</option>
            {athletes.items.map((athlete) => (
              <option key={athlete.id} value={athlete.id}>
                {athlete.fullName}
                {athlete.currentAssociations.length
                  ? " · " +
                    athlete.currentAssociations
                      .map((item) => `${item.categoryName}: ${item.teamName}`)
                      .join(", ")
                  : " · sem equipe"}
              </option>
            ))}
          </select>
          {athletes.nextCursor ? (
            <Link
              className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2"
              href={`${base}/add?cursor=${encodeURIComponent(athletes.nextCursor)}`}
            >
              Ver mais atletas
            </Link>
          ) : null}
        </div>
      )}
      <ShirtNumberField
        prefix="existing"
        value={shirtNumber}
        onChange={setShirtNumber}
      />
      <JustificationField
        prefix="existing"
        value={justification}
        onChange={setJustification}
      />
      {validationMessage ? (
        <p role="alert" className="text-sm text-on-error-container">
          {validationMessage}
        </p>
      ) : null}
      <Message state={state} />
      {state.kind === "error" &&
      state.code === "ATHLETE_ALREADY_ASSOCIATED_IN_CATEGORY" ? (
        <p className="text-sm text-on-surface-variant">
          A associação não foi alterada. Para trocar de equipe nesta categoria,
          use a transferência explícita.
        </p>
      ) : null}
      <button
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 sm:w-auto"
        disabled={pending || !athleteId}
        type="submit"
      >
        <UserPlus aria-hidden="true" className="size-4" />
        {pending ? "Adicionando…" : "Adicionar ao elenco"}
      </button>
    </form>
  );
}

export function CreateAndAddAthleteForm({
  championshipId,
  categoryId,
  teamId,
}: {
  championshipId: string;
  categoryId: string;
  teamId: string;
}) {
  const router = useRouter();
  const action = createAndAddRosterAthleteAction.bind(
    null,
    championshipId,
    categoryId,
    teamId,
  );
  const [state, formAction, pending] = useActionState(action, idle);
  const [fullName, setFullName] = useState("");
  const [shirtNumber, setShirtNumber] = useState("");
  const [justification, setJustification] = useState("");
  const [confirm, setConfirm] = useState(false);
  const base =
    "/championships/" +
    encodeURIComponent(championshipId) +
    "/categories/" +
    encodeURIComponent(categoryId) +
    "/teams/" +
    encodeURIComponent(teamId) +
    "/roster";
  useEffect(() => {
    if (state.kind === "saved") router.push(base);
    if (
      state.kind === "invalid" ||
      state.kind === "error" ||
      state.kind === "duplicate"
    ) {
      setFullName(state.values.fullName);
      setShirtNumber(state.values.shirtNumber);
      setJustification(state.values.justification);
    }
  }, [base, router, state]);
  const nameError = fullName ? validateAthleteName(fullName) : null;
  return (
    <form
      action={formAction}
      className="space-y-5 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-6"
    >
      <input
        name="confirmEquivalentName"
        type="hidden"
        value={confirm ? "true" : "false"}
      />
      <h2 className="font-heading text-xl font-bold">
        Cadastrar e adicionar atleta
      </h2>
      <p className="text-sm leading-6 text-on-surface-variant">
        O cadastro e o vínculo serão criados juntos. Se uma operação falhar,
        nenhuma parte será mantida.
      </p>
      <div className="space-y-2">
        <label className="text-sm font-semibold" htmlFor="roster-athlete-name">
          Nome completo <span aria-hidden="true">*</span>
        </label>
        <input
          aria-describedby="roster-athlete-name-help roster-athlete-name-error"
          aria-invalid={Boolean(nameError)}
          autoComplete="off"
          className="min-h-12 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-base outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
          id="roster-athlete-name"
          name="fullName"
          onChange={(event) => {
            setFullName(event.target.value);
            setConfirm(false);
          }}
          required
          value={fullName}
        />
        <p
          className="text-xs text-on-surface-variant"
          id="roster-athlete-name-help"
        >
          De 2 a 120 caracteres após normalização.
        </p>
        {nameError ? (
          <p
            className="text-sm text-on-error-container"
            id="roster-athlete-name-error"
          >
            {nameError}
          </p>
        ) : null}
      </div>
      <ShirtNumberField
        prefix="new"
        value={shirtNumber}
        onChange={setShirtNumber}
      />
      <JustificationField
        prefix="new"
        value={justification}
        onChange={setJustification}
      />
      {state.kind === "duplicate" ? (
        <section
          className="space-y-3 rounded-lg border border-warning/50 bg-warning-container p-4 text-on-warning-container"
          role="alert"
          aria-labelledby="possible-duplicate-title"
        >
          <h3 className="font-semibold" id="possible-duplicate-title">
            Possível cadastro duplicado
          </h3>
          <p className="text-sm leading-6">{state.message}</p>
          {state.candidates.length ? (
            <ul className="space-y-2">
              {state.candidates.map((candidate) => (
                <li
                  key={candidate.id}
                  className="rounded-md border border-warning/40 bg-surface-container-lowest p-3 text-on-surface"
                >
                  <strong>{candidate.fullName}</strong>
                  {candidate.currentAssociations.length ? (
                    <ul className="mt-1 text-sm text-on-surface-variant">
                      {candidate.currentAssociations.map((association) => (
                        <li key={association.categoryId + association.teamId}>
                          {association.categoryName}: {association.teamName}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-on-surface-variant">
                      Sem equipe vinculada.
                    </p>
                  )}
                  <Link
                    className="mt-2 inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2"
                    href={
                      base +
                      "/add?athleteId=" +
                      encodeURIComponent(candidate.id)
                    }
                  >
                    Utilizar cadastro existente
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input
              checked={confirm}
              className="mt-1 size-5 accent-primary"
              onChange={(event) => setConfirm(event.target.checked)}
              type="checkbox"
            />
            Confirmo que esta é uma atleta diferente, mesmo com nome
            equivalente.
          </label>
          <p className="text-xs">
            Esta confirmação cria outro cadastro; não mescla informações.
          </p>
        </section>
      ) : null}
      {state.kind === "invalid" || state.kind === "error" ? (
        <Message state={state} />
      ) : null}
      <button
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 sm:w-auto"
        disabled={pending || (state.kind === "duplicate" && !confirm)}
        type="submit"
      >
        <UserRoundPlus aria-hidden="true" className="size-4" />
        {pending
          ? "Salvando…"
          : state.kind === "duplicate"
            ? "Confirmar e cadastrar homônima"
            : "Cadastrar e adicionar"}
      </button>
    </form>
  );
}
