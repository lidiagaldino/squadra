function isJavaWhitespace(value: string): boolean {
  const codePoint = value.codePointAt(0) ?? 0;
  return (
    /\p{Z}/u.test(value) ||
    (codePoint >= 0x09 && codePoint <= 0x0d) ||
    (codePoint >= 0x1c && codePoint <= 0x1f)
  );
}

export function normalizeAthleteName(value: string): string {
  let result = "";
  let pendingSpace = false;
  for (const codePoint of value) {
    if (isJavaWhitespace(codePoint)) {
      if (result) pendingSpace = true;
    } else {
      if (pendingSpace) result += " ";
      result += codePoint;
      pendingSpace = false;
    }
  }
  return result;
}

export function athleteNameLength(value: string): number {
  return Array.from(normalizeAthleteName(value)).length;
}

export function validateAthleteName(value: string): string | null {
  const length = athleteNameLength(value);
  if (length < 2 || length > 120) {
    return "O nome deve ter de 2 a 120 caracteres após a normalização.";
  }
  return null;
}

export function validateAthleteJustification(value: string): string | null {
  const normalized = value.trim();
  if (!normalized) return "Informe uma justificativa.";
  if (Array.from(normalized).length > 500) {
    return "A justificativa deve ter até 500 caracteres.";
  }
  return null;
}

export function validateAthleteQuery(value: string): string | null {
  const normalized = normalizeAthleteName(value);
  const length = Array.from(normalized).length;
  if (length < 1 || length > 100) {
    return "A busca deve ter de 1 a 100 caracteres.";
  }
  return null;
}
