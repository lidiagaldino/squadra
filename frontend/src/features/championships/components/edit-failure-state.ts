import type { ChampionshipEditState } from "@/features/championships/edit-action-types";
import { ChampionshipApiError } from "@/features/championships/server/api";
import type { ChampionshipFieldErrors } from "@/features/championships/validation";

export function editFailureState(
  error: unknown,
  values: ChampionshipEditState["values"],
): ChampionshipEditState {
  if (error instanceof ChampionshipApiError) {
    if (error.kind === "stale-version") {
      return {
        kind: "conflict",
        message:
          "Este campeonato foi alterado desde a abertura desta página. Seus valores foram mantidos. Volte aos detalhes e abra a edição novamente para revisar a versão atual.",
        errors: {},
        values,
      };
    }
    if (error.kind === "precondition-required") {
      return actionError(
        values,
        "Não foi possível confirmar a versão do campeonato. Atualize a página e tente novamente.",
      );
    }
    if (error.kind === "conflict") {
      return actionError(
        values,
        "Esta alteração conflita com uma regra do campeonato. Revise os dados antes de tentar novamente.",
      );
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
