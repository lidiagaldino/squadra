"use client";

import type { ChampionshipFormValues } from "@/features/championships/action-types";
import { timeZones } from "@/features/championships/validation";

const inputClass =
  "min-h-11 w-full rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30";

export function ChampionshipFields({
  dateError,
  errors,
  onDateChange,
  timeZoneOptions,
  values,
}: {
  dateError?: string | null;
  errors: Partial<Record<keyof ChampionshipFormValues, string>>;
  onDateChange?: () => void;
  timeZoneOptions?: readonly string[];
  values: ChampionshipFormValues;
}) {
  const availableTimeZones = [
    ...new Set([...(timeZoneOptions ?? []), ...timeZones]),
  ];
  return (
    <>
      <Field
        error={errors.name}
        htmlFor="championship-name"
        label="Nome do campeonato *"
      >
        <input
          autoComplete="off"
          className={inputClass}
          defaultValue={values.name}
          id="championship-name"
          aria-describedby={errors.name ? "championship-name-error" : undefined}
          aria-invalid={Boolean(errors.name)}
          maxLength={120}
          name="name"
          placeholder="Ex.: Copa Vila Madalena Feminina 2026"
          required
        />
      </Field>

      <Field
        error={errors.description}
        htmlFor="championship-description"
        label="Descrição (opcional)"
      >
        <textarea
          className={`${inputClass} min-h-20 resize-y py-3`}
          defaultValue={values.description}
          id="championship-description"
          aria-describedby={
            errors.description ? "championship-description-error" : undefined
          }
          aria-invalid={Boolean(errors.description)}
          maxLength={2_000}
          name="description"
          placeholder="Resumo da competição, faixa etária ou observações gerais."
          rows={3}
        />
      </Field>

      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Datas opcionais</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            error={errors.startDate ?? dateError ?? undefined}
            htmlFor="championship-start-date"
            label="Data inicial (opcional)"
          >
            <input
              className={`${inputClass} font-mono tabular-nums`}
              defaultValue={values.startDate}
              id="championship-start-date"
              aria-describedby={
                errors.startDate || dateError
                  ? "championship-start-date-error"
                  : undefined
              }
              aria-invalid={Boolean(errors.startDate || dateError)}
              name="startDate"
              onChange={onDateChange}
              type="date"
            />
          </Field>
          <Field
            error={errors.endDate ?? dateError ?? undefined}
            htmlFor="championship-end-date"
            label="Data final (opcional)"
          >
            <input
              className={`${inputClass} font-mono tabular-nums`}
              defaultValue={values.endDate}
              id="championship-end-date"
              aria-describedby={
                errors.endDate || dateError
                  ? "championship-end-date-error"
                  : undefined
              }
              aria-invalid={Boolean(errors.endDate || dateError)}
              name="endDate"
              onChange={onDateChange}
              type="date"
            />
          </Field>
        </div>
        <p className="text-sm leading-5 text-on-surface-variant">
          Informe as duas datas ou deixe ambas em branco.
        </p>
      </fieldset>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          error={errors.location}
          htmlFor="championship-location"
          label="Local (opcional)"
        >
          <input
            className={inputClass}
            defaultValue={values.location}
            id="championship-location"
            aria-describedby={
              errors.location ? "championship-location-error" : undefined
            }
            aria-invalid={Boolean(errors.location)}
            maxLength={255}
            name="location"
            placeholder="Ex.: Parque Villa-Lobos, São Paulo - SP"
          />
        </Field>
        <Field
          error={errors.timeZone}
          htmlFor="championship-time-zone"
          label="Fuso horário *"
        >
          <select
            className={`${inputClass} font-mono text-sm`}
            defaultValue={values.timeZone}
            id="championship-time-zone"
            aria-describedby={
              errors.timeZone ? "championship-time-zone-error" : undefined
            }
            aria-invalid={Boolean(errors.timeZone)}
            name="timeZone"
            required
          >
            {availableTimeZones.map((timeZone) => (
              <option key={timeZone} value={timeZone}>
                {timeZone}
                {timeZone === "America/Sao_Paulo" ? " (Brasília)" : ""}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </>
  );
}

function Field({
  children,
  error,
  htmlFor,
  label,
}: {
  children: React.ReactNode;
  error?: string;
  htmlFor: string;
  label: string;
}) {
  const errorId = `${htmlFor}-error`;
  return (
    <label
      className="flex w-full flex-col gap-1.5 text-sm font-semibold text-on-surface"
      htmlFor={htmlFor}
    >
      {label}
      {children}
      {error ? (
        <span
          className="text-sm font-normal text-destructive"
          id={errorId}
          role="alert"
        >
          {error}
        </span>
      ) : null}
    </label>
  );
}
