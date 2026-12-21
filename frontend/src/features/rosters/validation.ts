export function validateRosterJustification(value: string): string | null {
  const normalized = value.trim();
  if (!normalized) return "Informe uma justificativa.";
  if (Array.from(normalized).length > 500) {
    return "A justificativa deve ter até 500 caracteres.";
  }
  return null;
}

export function validateRosterShirtNumber(value: string): string | null {
  if (value === "") return null;
  if (!/^(?:0|[1-9]\d?)$/u.test(value)) {
    return "Informe um número inteiro entre 0 e 99, ou deixe o campo vazio.";
  }
  const number = Number(value);
  return number >= 0 && number <= 99
    ? null
    : "Informe um número inteiro entre 0 e 99.";
}

export function rosterShirtNumber(value: string): number | null {
  return value === "" ? null : Number(value);
}
