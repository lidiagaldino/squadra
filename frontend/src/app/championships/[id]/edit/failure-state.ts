import type { ChampionshipFieldErrors } from "@/app/championships/new/validation";
import { ChampionshipApiError } from "@/lib/api/championships";
import type { ChampionshipEditState } from "./action-types";

export function editFailureState(
  error: unknown,
  values: ChampionshipEditState["values"],
): ChampionshipEditState {
  if (error instanceof ChampionshipApiError) {
    if (error.kind === "conflict") {
      return {
        kind: "conflict",
        message:
          "Este campeonato foi alterado desde a abertura desta página. Seus valores foram mantidos. Volte aos detalhes e abra a edição novamente para revisar a versão atual.",
        errors: {},
        values,
      };
    }
    if (error.kind === "unauthenticated") {
      return actionError(
        values,
        "Sua sessão expirou. Entre novamente para continuar.",
      );
    }
    if (error.kind === "not-found") {
      return actionError(values, "Este campeonato não está disponível.");
    }
    if (error.kind === "forbidden") {
      return actionError(
        values,
        "Você não tem permissão para editar este campeonato.",
      );
    }
    if (error.kind === "invalid") {
      return actionError(
        values,
        "Revise os campos informados e tente novamente.",
      );
    }
  }
  return actionError(
    values,
    "Não foi possível salvar as alterações. Tente novamente em instantes.",
  );
}

function actionError(
  values: ChampionshipEditState["values"],
  message: string,
  errors: ChampionshipFieldErrors = {},
): ChampionshipEditState {
  return { kind: "error", message, errors, values };
}
