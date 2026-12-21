import {
  type ChampionshipFormValues,
  EMPTY_CHAMPIONSHIP_FORM,
} from "./action-types";

export const timeZones = [
  "America/Sao_Paulo",
  "America/Manaus",
  "America/Fortaleza",
  "America/Cuiaba",
  "America/Rio_Branco",
] as const;

export type ChampionshipFieldErrors = Partial<
  Record<keyof ChampionshipFormValues, string>
>;

export function readChampionshipForm(formData: FormData) {
  const values = { ...EMPTY_CHAMPIONSHIP_FORM };
  const errors: ChampionshipFieldErrors = {};

  for (const field of Object.keys(values) as (keyof ChampionshipFormValues)[]) {
    const value = formData.get(field);
    if (typeof value === "string") {
      values[field] = value.trim();
    }
  }

  if (!values.name) {
    errors.name = "Informe o nome do campeonato.";
  } else if (values.name.length > 120) {
    errors.name = "Use até 120 caracteres.";
  }

  if (values.description.length > 2_000) {
    errors.description = "Use até 2.000 caracteres.";
  }

  if (values.location.length > 255) {
    errors.location = "Use até 255 caracteres.";
  }

  if (Boolean(values.startDate) !== Boolean(values.endDate)) {
    errors.startDate = "Informe as duas datas ou deixe ambas em branco.";
    errors.endDate = errors.startDate;
  } else if (values.startDate && values.endDate && !isDate(values.startDate)) {
    errors.startDate = "Informe uma data inicial válida.";
  } else if (values.startDate && values.endDate && !isDate(values.endDate)) {
    errors.endDate = "Informe uma data final válida.";
  } else if (
    values.startDate &&
    values.endDate &&
    values.endDate < values.startDate
  ) {
    errors.endDate = "A data final deve ser igual ou posterior à inicial.";
  }

  if (!isValidTimeZone(values.timeZone)) {
    errors.timeZone = "Selecione um fuso horário válido.";
  }

  return { values, errors };
}

function isValidTimeZone(value: string): boolean {
  if (!value) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.valueOf()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}
