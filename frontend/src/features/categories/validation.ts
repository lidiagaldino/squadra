export function normalizeCategoryName(value: string): string {
  return value.trim().replace(/\s+/gu, " ");
}

export function categoryNameLength(value: string): number {
  return Array.from(normalizeCategoryName(value)).length;
}

export function validateCategoryName(value: string): string | null {
  const normalized = normalizeCategoryName(value);
  const length = Array.from(normalized).length;
  if (length < 2 || length > 60) {
    return "O nome deve ter de 2 a 60 caracteres após a normalização.";
  }
  return null;
}

export function validateCategoryJustification(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "Informe uma justificativa.";
  if (Array.from(trimmed).length > 500) {
    return "A justificativa deve ter até 500 caracteres.";
  }
  return null;
}

export function validateCategoryQuery(value: string): string | null {
  const normalized = value.trim().replace(/\s+/gu, " ");
  const length = Array.from(normalized).length;
  if (length < 1 || length > 100) {
    return "A busca deve ter de 1 a 100 caracteres.";
  }
  return null;
}
