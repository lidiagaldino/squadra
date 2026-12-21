"use client";

import {
  ArrowLeft,
  CheckCircle2,
  CircleAlert,
  LockKeyhole,
  Save,
} from "lucide-react";
import Link from "next/link";
import { type FormEvent, useActionState, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  type ChampionshipEditState,
  editFormValues,
} from "@/features/championships/edit-action-types";
import { updateChampionshipAction } from "@/features/championships/server/update-actions";
import type { ChampionshipDetails } from "@/features/championships/types";
import { ChampionshipFields } from "./championship-fields";

export function ChampionshipEditForm({
  championship,
  initialState,
}: {
  championship: ChampionshipDetails;
  initialState?: ChampionshipEditState;
}) {
  const initial: ChampionshipEditState = initialState ?? {
    kind: "idle",
    values: editFormValues(championship),
  };
  const actionWithVersion = updateChampionshipAction.bind(
    null,
    championship.id,
    championship.version,
  );
  const [state, action, pending] = useActionState(actionWithVersion, initial);
  const [dateError, setDateError] = useState<string | null>(null);

  if (state.kind === "updated") {
    return <EditConfirmation championship={state.championship} />;
  }

  const errors =
    state.kind === "invalid" ||
    state.kind === "error" ||
    state.kind === "conflict"
      ? state.errors
      : {};

  function validateDates(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    const startDate = data.get("startDate");
    const endDate = data.get("endDate");
    if (typeof startDate === "string" && typeof endDate === "string") {
      if (Boolean(startDate) !== Boolean(endDate)) {
        event.preventDefault();
        setDateError("Informe as duas datas ou deixe ambas em branco.");
        return;
      }
      if (startDate && endDate && endDate < startDate) {
        event.preventDefault();
        setDateError("A data final deve ser igual ou posterior à inicial.");
        return;
      }
    }
    setDateError(null);
  }

  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <header className="flex flex-col gap-3">
        <Link
          className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-medium text-on-surface-variant hover:text-primary"
          href={`/championships/${encodeURIComponent(championship.id)}`}
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
          <span>Voltar aos detalhes</span>
        </Link>
        <div className="space-y-2">
          <h1 className="break-words font-heading text-[26px] leading-8 font-bold tracking-[-0.25px] text-on-surface md:text-4xl md:leading-[42px]">
            Editar campeonato
          </h1>
          <p className="max-w-2xl break-words text-sm leading-6 text-on-surface-variant">
            Atualize as informações de {championship.name}.
          </p>
        </div>
      </header>

      <div
        className="flex items-start gap-3 rounded-md border border-outline-variant bg-surface-container-low p-4 text-sm leading-6 text-on-surface xl:hidden"
        role="status"
      >
        <LockKeyhole
          aria-hidden="true"
          className="mt-0.5 size-5 shrink-0 text-primary"
        />
        <p>
          Este campeonato continuará como rascunho privado. A edição atualiza
          somente os campos do formulário.
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12 xl:gap-8">
        <div className="flex flex-col gap-4 xl:col-span-8">
          {state.kind === "invalid" ||
          state.kind === "error" ||
          state.kind === "conflict" ? (
            <Alert variant="destructive">
              <CircleAlert aria-hidden="true" />
              <AlertTitle>
                {state.kind === "conflict"
                  ? "Outra alteração foi salva"
                  : "Não foi possível salvar o campeonato"}
              </AlertTitle>
              <AlertDescription>{state.message}</AlertDescription>
            </Alert>
          ) : null}

          <form
            action={action}
            className="flex flex-col gap-4 rounded-lg border border-outline-variant bg-surface-container-lowest p-4 sm:gap-5 sm:p-6 lg:gap-6 lg:p-8"
            onSubmit={validateDates}
          >
            <ChampionshipFields
              dateError={dateError}
              errors={errors}
              onDateChange={() => setDateError(null)}
              timeZoneOptions={[championship.timeZone]}
              values={state.values}
            />
            <div className="flex flex-col gap-3 border-t border-outline-variant pt-4 sm:flex-row sm:justify-end">
              <Button disabled={pending} type="submit">
                {pending ? (
                  <span role="status">Salvando…</span>
                ) : (
                  <>
                    <Save aria-hidden="true" className="size-4" />
                    Salvar alterações
                  </>
                )}
              </Button>
              <Link
                className={buttonVariants({ variant: "outline" })}
                href={`/championships/${encodeURIComponent(championship.id)}`}
              >
                Cancelar
              </Link>
            </div>
          </form>
        </div>

        <aside className="hidden flex-col gap-4 xl:col-span-4 xl:flex">
          <div
            className="flex flex-col gap-3 rounded-md border border-outline-variant bg-surface-container-low p-6"
            role="status"
          >
            <div className="flex items-center gap-2 font-semibold text-on-surface">
              <LockKeyhole aria-hidden="true" className="size-5 text-primary" />
              Rascunho privado
            </div>
            <p className="text-sm leading-6 text-on-surface-variant">
              Somente nome, descrição, datas, local e fuso horário podem ser
              atualizados nesta etapa.
            </p>
          </div>
          <Card className="gap-2 p-6">
            <span className="font-mono text-xs font-semibold tracking-wide text-primary">
              SALVAMENTO SEGURO
            </span>
            <p className="text-sm leading-6 text-on-surface-variant">
              Se outra alteração for salva antes desta, seus valores serão
              mantidos para revisão e não substituirão os dados mais recentes.
            </p>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function EditConfirmation({
  championship,
}: {
  championship: ChampionshipDetails;
}) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 md:gap-8">
      <Alert
        className="border-success bg-success-container text-on-surface"
        role="status"
      >
        <CheckCircle2 aria-hidden="true" className="text-success" />
        <div>
          <AlertTitle>Alterações salvas</AlertTitle>
          <AlertDescription className="text-on-surface-variant">
            As informações de {championship.name} foram atualizadas. O
            campeonato permanece como rascunho privado.
          </AlertDescription>
        </div>
      </Alert>
      <article className="flex flex-col gap-5 rounded-lg border border-outline-variant bg-surface-container-lowest p-5 sm:p-6 lg:gap-7 lg:p-8">
        <header className="space-y-2">
          <p className="font-mono text-xs font-semibold tracking-wide text-primary">
            ATUALIZAÇÃO CONFIRMADA
          </p>
          <h1 className="break-words font-heading text-2xl leading-8 font-bold text-on-surface sm:text-3xl sm:leading-9">
            {championship.name}
          </h1>
        </header>
        <footer className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Link
            className={buttonVariants({ variant: "outline" })}
            href="/dashboard"
          >
            Voltar para Meus campeonatos
          </Link>
          <Link
            className={buttonVariants()}
            href={`/championships/${encodeURIComponent(championship.id)}`}
          >
            Ver campeonato
          </Link>
        </footer>
      </article>
    </div>
  );
}
