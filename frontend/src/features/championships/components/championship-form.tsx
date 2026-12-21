"use client";

import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Clock3,
  LockKeyhole,
  MapPin,
  Plus,
} from "lucide-react";
import Link from "next/link";
import { type FormEvent, useActionState, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  type ChampionshipActionState,
  EMPTY_CHAMPIONSHIP_FORM,
} from "@/features/championships/action-types";
import { createChampionshipAction } from "@/features/championships/server/create-actions";
import { ChampionshipFields } from "./championship-fields";

const initialState: ChampionshipActionState = {
  kind: "idle",
  values: EMPTY_CHAMPIONSHIP_FORM,
};

export function ChampionshipForm({
  initialState: stateOverride = initialState,
}: {
  initialState?: ChampionshipActionState;
} = {}) {
  const [state, action, pending] = useActionState(
    createChampionshipAction,
    stateOverride,
  );
  const [dateError, setDateError] = useState<string | null>(null);

  if (state.kind === "created") {
    return <CreationConfirmation championship={state.championship} />;
  }

  const values = state.values;
  const errors =
    state.kind === "invalid" || state.kind === "error" ? state.errors : {};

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
          href="/dashboard"
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
          <span>Meus campeonatos</span>
        </Link>
        <div className="space-y-2">
          <h1 className="font-heading text-[26px] leading-8 font-bold tracking-[-0.25px] text-on-surface md:text-4xl md:leading-[42px]">
            Criar campeonato
          </h1>
          <p className="max-w-2xl text-sm leading-6 text-on-surface-variant">
            Preencha as informações básicas para registrar sua competição.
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
          Este campeonato será salvo inicialmente como rascunho e com
          visibilidade privada.
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12 xl:gap-8">
        <div className="flex flex-col gap-4 xl:col-span-8">
          {state.kind === "invalid" || state.kind === "error" ? (
            <Alert variant="destructive">
              <CircleAlert aria-hidden="true" />
              <AlertTitle>Não foi possível criar o campeonato</AlertTitle>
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
              values={values}
            />

            <div className="flex flex-col gap-3 border-t border-outline-variant pt-4 sm:flex-row sm:justify-end">
              <ChampionshipSubmitButton pending={pending} />
              <Link
                className={buttonVariants({ variant: "outline" })}
                href="/dashboard"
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
              Estado inicial
            </div>
            <p className="text-sm leading-6 text-on-surface-variant">
              Este campeonato será salvo inicialmente como rascunho e com
              visibilidade privada. Apenas você, como organizadora, terá acesso
              às informações.
            </p>
          </div>
          <Card className="gap-2 p-6">
            <span className="font-mono text-xs font-semibold tracking-wide text-primary">
              CAMPOS OPCIONAIS
            </span>
            <p className="text-sm leading-6 text-on-surface-variant">
              Se ainda não tiver datas ou local definidos, deixe esses campos em
              branco. Eles poderão ser preenchidos depois.
            </p>
          </Card>
        </aside>
      </div>
    </div>
  );
}

export function ChampionshipSubmitButton({ pending }: { pending: boolean }) {
  return (
    <Button disabled={pending} type="submit">
      {pending ? (
        <span role="status">Salvando…</span>
      ) : (
        <>
          <Plus aria-hidden="true" className="size-4" />
          Criar campeonato
        </>
      )}
    </Button>
  );
}

export function CreationConfirmation({
  championship,
}: {
  championship: Extract<
    ChampionshipActionState,
    { kind: "created" }
  >["championship"];
}) {
  const dates =
    championship.startDate && championship.endDate
      ? `${formatDate(championship.startDate)} – ${formatDate(championship.endDate)}`
      : "Ainda não definidas";

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 md:gap-8">
      <Alert
        className="border-success bg-success-container text-on-surface"
        role="status"
      >
        <CheckCircle2 aria-hidden="true" className="text-success" />
        <div>
          <AlertTitle>Campeonato criado com sucesso</AlertTitle>
          <AlertDescription className="text-on-surface-variant">
            Os dados iniciais foram salvos como rascunho privado. Você já pode
            consultar e editar este campeonato.
          </AlertDescription>
        </div>
      </Alert>

      <article className="flex flex-col gap-5 rounded-lg border border-outline-variant bg-surface-container-lowest p-5 sm:p-6 lg:gap-7 lg:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-warning-container px-3 py-1 text-xs font-semibold text-on-surface">
              Rascunho
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-container-high px-3 py-1 text-xs font-semibold text-on-surface">
              <LockKeyhole aria-hidden="true" className="size-3.5" />
              Privado
            </span>
          </div>
          <span className="font-mono text-xs font-semibold tracking-wide text-on-surface-variant">
            CRIADO AGORA
          </span>
        </div>

        <header className="flex flex-col gap-2">
          <h1 className="font-heading text-2xl leading-8 font-bold text-on-surface sm:text-3xl sm:leading-9">
            {championship.name}
          </h1>
          {championship.description ? (
            <p className="max-w-prose text-sm leading-6 text-on-surface-variant">
              {championship.description}
            </p>
          ) : null}
        </header>

        <dl className="grid grid-cols-1 gap-4 border-y border-outline-variant py-4 md:grid-cols-3">
          <SummaryItem Icon={CalendarDays} label="Datas" value={dates} />
          <SummaryItem
            Icon={MapPin}
            label="Local"
            value={championship.location || "Ainda não definido"}
          />
          <SummaryItem
            Icon={Clock3}
            label="Fuso horário"
            value={championship.timeZone}
          />
        </dl>

        <footer className="flex flex-col gap-3 sm:flex-row sm:justify-between">
          <Link
            className={buttonVariants({ variant: "outline" })}
            href="/championships/new"
          >
            Criar outro campeonato
          </Link>
          <Link
            className={buttonVariants()}
            href={`/championships/${encodeURIComponent(championship.id)}`}
          >
            Ver detalhes do campeonato
          </Link>
          <Link
            className={buttonVariants({ variant: "outline" })}
            href="/dashboard"
          >
            Voltar para Meus campeonatos
          </Link>
        </footer>
      </article>
    </div>
  );
}

function SummaryItem({
  Icon,
  label,
  value,
}: {
  Icon: typeof CalendarDays;
  label: string;
  value: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm font-medium text-on-surface-variant">{label}</dt>
      <dd className="flex items-start gap-2 break-words text-sm leading-5 text-on-surface">
        <Icon
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-primary"
        />
        {value}
      </dd>
    </div>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00.000Z`));
}
