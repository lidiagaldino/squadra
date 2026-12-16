"use server";

import "server-only";
import { context, propagation } from "@opentelemetry/api";
import { auth0 } from "@/lib/auth/auth0";
import type {
  ChampionshipActionState,
  ChampionshipSummary,
} from "./action-types";
import { readChampionshipForm } from "./validation";

function apiUrl(path: string) {
  return new URL(path, process.env.SQUADRA_API_URL ?? "http://localhost:8081");
}

function isChampionship(value: unknown): value is ChampionshipSummary {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  const optionalDate = (candidate: unknown): candidate is string | null =>
    candidate === null || typeof candidate === "string";
  const optionalText = (candidate: unknown): candidate is string | null =>
    candidate === null || typeof candidate === "string";

  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    optionalText(item.description) &&
    optionalDate(item.startDate) &&
    optionalDate(item.endDate) &&
    optionalText(item.location) &&
    typeof item.timeZone === "string" &&
    item.status === "DRAFT" &&
    item.isPublished === false &&
    typeof item.createdAt === "string" &&
    typeof item.updatedAt === "string"
  );
}

export async function createChampionshipAction(
  _previous: ChampionshipActionState,
  formData: FormData,
): Promise<ChampionshipActionState> {
  const { values, errors } = readChampionshipForm(formData);
  if (Object.keys(errors).length > 0) {
    return {
      kind: "invalid",
      message: "Revise os campos destacados antes de continuar.",
      errors,
      values,
    };
  }

  try {
    const session = await auth0.getSession();
    if (!session) {
      return actionError(
        values,
        "Sua sessão expirou. Entre novamente para continuar.",
      );
    }

    const accessToken = (await auth0.getAccessToken()).token;
    const traceHeaders: Record<string, string> = {};
    propagation.inject(context.active(), traceHeaders);
    const headers = {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      ...traceHeaders,
    };
    const requestOptions = {
      headers,
      cache: "no-store" as const,
      signal: AbortSignal.timeout(8_000),
    };

    const provision = await fetch(apiUrl("/api/v1/me/provision"), {
      ...requestOptions,
      method: "POST",
    });
    if (provision.status === 401) {
      return actionError(
        values,
        "Sua sessão expirou. Entre novamente para continuar.",
      );
    }
    if (provision.status !== 200 && provision.status !== 201) {
      return actionError(
        values,
        "Não foi possível confirmar sua identidade. Tente novamente.",
      );
    }

    const response = await fetch(apiUrl("/api/v1/championships"), {
      ...requestOptions,
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        name: values.name,
        description: values.description || null,
        startDate: values.startDate || null,
        endDate: values.endDate || null,
        location: values.location || null,
        timeZone: values.timeZone,
      }),
    });

    if (response.status === 401) {
      return actionError(
        values,
        "Sua sessão expirou. Entre novamente para continuar.",
      );
    }
    if (response.status === 404) {
      return actionError(
        values,
        "Não foi possível confirmar sua identidade. Saia e entre novamente.",
      );
    }
    if (response.status === 400 || response.status === 422) {
      return actionError(
        values,
        "Revise os campos informados e tente novamente.",
      );
    }
    if (!response.ok) {
      return actionError(
        values,
        "Não foi possível salvar o campeonato agora. Tente novamente.",
      );
    }

    const payload: unknown = await response.json();
    if (!isChampionship(payload)) {
      return actionError(
        values,
        "O campeonato foi enviado, mas não foi possível confirmar a resposta.",
      );
    }
    return { kind: "created", championship: payload };
  } catch {
    return actionError(
      values,
      "Não foi possível conectar ao serviço. Tente novamente.",
    );
  }
}

function actionError(
  values: ReturnType<typeof readChampionshipForm>["values"],
  message: string,
): ChampionshipActionState {
  return { kind: "error", message, errors: {}, values };
}
