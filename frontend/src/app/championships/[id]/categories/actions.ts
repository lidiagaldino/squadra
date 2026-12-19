"use server";

import { revalidatePath } from "next/cache";
import {
  createChampionshipCategory,
  fetchChampionshipCategory,
  removeChampionshipCategory,
  updateChampionshipCategory,
} from "@/lib/api/categories";
import type { ChampionshipCategory } from "@/lib/api/category-types";
import {
  ChampionshipApiError,
  type ChampionshipApiError as ChampionshipApiFailure,
} from "@/lib/api/championships";
import {
  normalizeCategoryName,
  validateCategoryJustification,
  validateCategoryName,
} from "@/lib/categories/validation";

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export type CategoryFormValues = {
  name: string;
  justification: string;
  version: number;
};

export type CategoryFormState =
  | { kind: "idle" }
  | { kind: "invalid" | "error"; message: string; values: CategoryFormValues }
  | {
      kind: "conflict";
      message: string;
      values: CategoryFormValues;
      currentCategory: ChampionshipCategory | null;
    }
  | { kind: "created"; message: string; category: ChampionshipCategory }
  | { kind: "saved"; message: string; category: ChampionshipCategory };

export type CategoryRemovalState =
  | { kind: "idle" }
  | {
      kind: "invalid" | "error" | "dependency";
      message: string;
      values: CategoryFormValues;
    }
  | {
      kind: "conflict";
      message: string;
      values: CategoryFormValues;
      currentCategory: ChampionshipCategory | null;
    }
  | { kind: "removed"; message: string };

function errorMessage(error: unknown): string {
  if (!(error instanceof ChampionshipApiError)) {
    return "Não foi possível concluir a operação agora. Tente novamente.";
  }
  if (error.kind === "unauthenticated")
    return "Sua sessão expirou. Entre novamente.";
  if (error.kind === "forbidden")
    return "Você não tem permissão para gerenciar categorias.";
  if (error.kind === "not-found")
    return "Este campeonato ou categoria não está mais disponível.";
  if (error.kind === "invalid") return "Revise os campos e tente novamente.";
  if (error.kind === "precondition-required")
    return "A versão da categoria não foi enviada. Recarregue os dados.";
  if (error.kind === "stale-version")
    return "A categoria foi alterada por outra pessoa. Revise os dados atuais antes de continuar.";
  if (
    error.kind === "conflict" &&
    error.code === "CATEGORY_NAME_ALREADY_EXISTS"
  ) {
    return "Já existe uma categoria com esse nome neste campeonato.";
  }
  if (error.kind === "conflict" && error.code === "CATEGORY_HAS_DEPENDENCIES") {
    return "A categoria possui equipes ou outros registros vinculados e não pode ser removida.";
  }
  return "Não foi possível concluir a operação agora. Tente novamente.";
}

function isCategoryConflict(error: unknown, code: string): boolean {
  return (
    error instanceof ChampionshipApiError &&
    error.kind === "conflict" &&
    error.code === code
  );
}

function isStaleVersion(error: unknown): error is ChampionshipApiFailure {
  return (
    error instanceof ChampionshipApiError && error.kind === "stale-version"
  );
}

function validIds(championshipId: string, categoryId?: string) {
  return (
    uuidPattern.test(championshipId) &&
    (!categoryId || uuidPattern.test(categoryId))
  );
}

function valuesFrom(formData: FormData, version = 0): CategoryFormValues {
  return {
    name: String(formData.get("name") ?? ""),
    justification: String(formData.get("justification") ?? ""),
    version,
  };
}

export async function createCategoryAction(
  championshipId: string,
  _previous: CategoryFormState,
  formData: FormData,
): Promise<CategoryFormState> {
  const values = valuesFrom(formData);
  const nameError = validateCategoryName(values.name);
  const justificationError = validateCategoryJustification(
    values.justification,
  );
  if (!validIds(championshipId) || nameError || justificationError) {
    return {
      kind: "invalid",
      message: nameError ?? justificationError ?? "Requisição inválida.",
      values,
    };
  }
  try {
    const result = await createChampionshipCategory(
      championshipId,
      values.name,
      values.justification,
    );
    revalidatePath(`/championships/${championshipId}/categories`);
    return {
      kind: "created",
      message: "Categoria criada.",
      category: result.category,
    };
  } catch (error) {
    return { kind: "error", message: errorMessage(error), values };
  }
}

export async function updateCategoryAction(
  championshipId: string,
  categoryId: string,
  _previous: CategoryFormState,
  formData: FormData,
): Promise<CategoryFormState> {
  const version = Number(formData.get("version"));
  const values = valuesFrom(formData, version);
  const originalName = String(formData.get("originalName") ?? "");
  const nameError = validateCategoryName(values.name);
  const effectiveChange =
    normalizeCategoryName(values.name) !== normalizeCategoryName(originalName);
  const justificationError = effectiveChange
    ? validateCategoryJustification(values.justification)
    : values.justification.trim().length > 500
      ? "A justificativa deve ter até 500 caracteres."
      : null;
  if (
    !validIds(championshipId, categoryId) ||
    !Number.isSafeInteger(version) ||
    version < 0 ||
    nameError ||
    justificationError
  ) {
    return {
      kind: "invalid",
      message: nameError ?? justificationError ?? "Requisição inválida.",
      values,
    };
  }
  try {
    const result = await updateChampionshipCategory(
      championshipId,
      categoryId,
      version,
      values.name,
      values.justification,
    );
    // Hibernate increments @Version at transaction flush/commit, after the
    // application response value is mapped. Read the committed resource so
    // the next edit uses its authoritative version.
    const committedCategory = await fetchChampionshipCategory(
      championshipId,
      categoryId,
    )
      .then((current) => current.category)
      .catch(() => null);
    revalidatePath(`/championships/${championshipId}/categories`);
    revalidatePath(
      `/championships/${championshipId}/categories/${categoryId}/edit`,
    );
    return {
      kind: "saved",
      message: committedCategory
        ? "Categoria atualizada."
        : "Categoria atualizada. Recarregue os dados antes de editar novamente.",
      category: committedCategory ?? result.category,
    };
  } catch (error) {
    if (isStaleVersion(error)) {
      const currentCategory = await fetchChampionshipCategory(
        championshipId,
        categoryId,
      )
        .then((current) => current.category)
        .catch(() => null);
      return {
        kind: "conflict",
        message: errorMessage(error),
        values,
        currentCategory,
      };
    }
    return {
      kind: "error",
      message: isCategoryConflict(error, "CATEGORY_NAME_ALREADY_EXISTS")
        ? errorMessage(error)
        : errorMessage(error),
      values,
    };
  }
}

export async function removeCategoryAction(
  championshipId: string,
  categoryId: string,
  _previous: CategoryRemovalState,
  formData: FormData,
): Promise<CategoryRemovalState> {
  const version = Number(formData.get("version"));
  const values = valuesFrom(formData, version);
  const justificationError = validateCategoryJustification(
    values.justification,
  );
  if (
    !validIds(championshipId, categoryId) ||
    !Number.isSafeInteger(version) ||
    version < 0 ||
    justificationError
  ) {
    return {
      kind: "invalid",
      message: justificationError ?? "Requisição inválida.",
      values,
    };
  }
  try {
    await removeChampionshipCategory(
      championshipId,
      categoryId,
      version,
      values.justification,
    );
    revalidatePath(`/championships/${championshipId}/categories`);
    return { kind: "removed", message: "Categoria removida permanentemente." };
  } catch (error) {
    if (isStaleVersion(error)) {
      const currentCategory = await fetchChampionshipCategory(
        championshipId,
        categoryId,
      )
        .then((current) => current.category)
        .catch(() => null);
      return {
        kind: "conflict",
        message: errorMessage(error),
        values,
        currentCategory,
      };
    }
    if (isCategoryConflict(error, "CATEGORY_HAS_DEPENDENCIES")) {
      return { kind: "dependency", message: errorMessage(error), values };
    }
    return { kind: "error", message: errorMessage(error), values };
  }
}
