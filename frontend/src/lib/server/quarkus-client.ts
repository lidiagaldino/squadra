import "server-only";
import { context, propagation } from "@opentelemetry/api";
import { ChampionshipApiError } from "@/lib/http/api-error";
import { auth0 } from "@/lib/server/auth/auth0";

const allowedMethods = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const forwardedRequestHeaders = new Set(["accept", "content-type", "if-match"]);

export type QuarkusRequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  headers?: HeadersInit;
  body?: BodyInit | null;
  signal?: AbortSignal;
  authenticated?: boolean;
  timeoutMs?: number;
};

function baseUrl(): URL {
  let url: URL;
  try {
    url = new URL(process.env.SQUADRA_API_URL ?? "http://localhost:8081");
  } catch {
    throw new ChampionshipApiError("unavailable");
  }

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username !== "" ||
    url.password !== "" ||
    url.pathname !== "/" ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    throw new ChampionshipApiError("unavailable");
  }
  return url;
}

function upstreamUrl(path: string): URL {
  if (
    !path.startsWith("/api/v1/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    /(?:^|\/)\.\.?\//u.test(path)
  ) {
    throw new ChampionshipApiError("unavailable");
  }

  const target = new URL(path, baseUrl());
  if (target.origin !== baseUrl().origin) {
    throw new ChampionshipApiError("unavailable");
  }
  return target;
}

function safeRequestHeaders(input?: HeadersInit): Headers {
  const result = new Headers({ Accept: "application/json" });
  if (!input) return result;

  const provided = new Headers(input);
  provided.forEach((value, name) => {
    const normalizedName = name.toLowerCase();
    if (forwardedRequestHeaders.has(normalizedName)) {
      result.set(normalizedName, value);
    }
  });
  return result;
}

export async function quarkusFetch(
  path: string,
  options: QuarkusRequestOptions = {},
): Promise<Response> {
  const method = options.method ?? "GET";
  if (!allowedMethods.has(method)) {
    throw new ChampionshipApiError("invalid");
  }

  const target = upstreamUrl(path);
  const headers = safeRequestHeaders(options.headers);

  if (options.authenticated !== false) {
    const session = await auth0.getSession().catch(() => null);
    if (!session) throw new ChampionshipApiError("unauthenticated");

    try {
      const token = (await auth0.getAccessToken()).token;
      headers.set("Authorization", `Bearer ${token}`);
    } catch {
      throw new ChampionshipApiError("unauthenticated");
    }
  }

  const traceHeaders: Record<string, string> = {};
  propagation.inject(context.active(), traceHeaders);
  for (const [name, value] of Object.entries(traceHeaders)) {
    if (name.toLowerCase() === "traceparent") headers.set(name, value);
    if (
      name.toLowerCase() === "tracestate" &&
      value.length <= 512 &&
      !/[\r\n]/u.test(value)
    ) {
      headers.set(name, value);
    }
  }

  const timeout = AbortSignal.timeout(options.timeoutMs ?? 8_000);
  const signal = options.signal
    ? AbortSignal.any([timeout, options.signal])
    : timeout;

  try {
    return await fetch(target, {
      method,
      headers,
      ...(options.body === undefined ? {} : { body: options.body }),
      cache: "no-store",
      signal,
    });
  } catch {
    throw new ChampionshipApiError("unavailable");
  }
}
