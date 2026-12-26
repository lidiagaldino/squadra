"use server";

import "server-only";
import { revalidatePath } from "next/cache";
import { editFailureState } from "@/features/championships/components/edit-failure-state";
import type { ChampionshipEditState } from "@/features/championships/edit-action-types";
import { updateChampionshipDetails } from "@/features/championships/server/api";
import { readChampionshipForm } from "@/features/championships/validation";

export async function updateChampionshipAction(
  championshipId: string,
  expectedVersion: number,
  _previous: ChampionshipEditState,
  formData: FormData,
): Promise<ChampionshipEditState> {
  const { values, errors } = readChampionshipForm(formData);
  if (Object.keys(errors).length > 0) {
    return {
      kind: "invalid",
      message: "Revise os campos destacados antes de salvar.",
      errors,
      values,
    };
  }

  if (
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(championshipId) ||
    !Number.isSafeInteger(expectedVersion) ||
    expectedVersion < 0
  ) {
    return {
      kind: "error",
      message:
        "Não foi possível validar o campeonato. Volte aos detalhes e tente novamente.",
      errors: {},
      values,
    };
  }

  try {
    const result = await updateChampionshipDetails(
      championshipId,
      expectedVersion,
      {
        name: values.name,
        description: values.description || null,
        startDate: values.startDate || null,
        endDate: values.endDate || null,
        location: values.location || null,
        timeZone: values.timeZone,
      },
    );
    revalidatePath("/dashboard");
    revalidatePath(`/championships/${championshipId}`);
    revalidatePath(`/championships/${championshipId}/edit`);
    return { kind: "updated", values, championship: result };
  } catch (error) {
    return editFailureState(error, values);
  }
}
