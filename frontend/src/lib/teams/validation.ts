export function normalizeTeamName(value: string): string {
  return value.trim().replace(/\s+/gu, " ");
}

export function teamNameLength(value: string): number {
  return Array.from(normalizeTeamName(value)).length;
}

export function validateTeamName(value: string): string | null {
  const length = teamNameLength(value);
  if (length < 2 || length > 100) {
    return "O nome deve ter de 2 a 100 caracteres após a normalização.";
  }
  return null;
}

export function validateTeamJustification(value: string): string | null {
  const normalized = value.trim();
  if (!normalized) return "Informe uma justificativa.";
  if (Array.from(normalized).length > 500) {
    return "A justificativa deve ter até 500 caracteres.";
  }
  return null;
}

export function validateTeamQuery(value: string): string | null {
  const normalized = value.trim().replace(/\s+/gu, " ");
  const length = Array.from(normalized).length;
  if (length < 1 || length > 100) {
    return "A busca deve ter de 1 a 100 caracteres.";
  }
  return null;
}
