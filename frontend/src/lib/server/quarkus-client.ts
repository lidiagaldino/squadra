import "server-only";
import {
  context,
  metrics,
  propagation,
  SpanKind,
  SpanStatusCode,
  trace,
} from "@opentelemetry/api";
import { ChampionshipApiError } from "@/lib/http/api-error";
import { auth0 } from "@/lib/server/auth/auth0";
import { getCloudRunIdentityToken } from "@/lib/server/cloud-run-identity";

const allowedMethods = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const forwardedRequestHeaders = new Set(["accept", "content-type", "if-match"]);
const upstreamMeter = metrics.getMeter("squadra-web.upstream");
const upstreamRequestDuration = upstreamMeter.createHistogram(
  "squadra.upstream.request.duration",
  { description: "Duration of server-to-Quarkus requests", unit: "ms" },
);
const upstreamRequestCount = upstreamMeter.createCounter(
  "squadra.upstream.requests",
  { description: "Count of server-to-Quarkus requests" },
);

function recordUpstreamRequest(
  durationMs: number,
  method: string,
  outcome: "success" | "http_error" | "unavailable",
) {
  const attributes = {
    "http.request.method": method,
    "squadra.request.outcome": outcome,
  };
  upstreamRequestDuration.record(durationMs, attributes);
  upstreamRequestCount.add(1, attributes);
}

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

  const cloudRunAudience = process.env.SQUADRA_API_IAM_AUDIENCE?.trim();
  if (cloudRunAudience) {
    if (cloudRunAudience !== baseUrl().origin) {
      throw new ChampionshipApiError("unavailable");
    }

    try {
      const identityToken = await getCloudRunIdentityToken(cloudRunAudience);
      headers.set("X-Serverless-Authorization", `Bearer ${identityToken}`);
    } catch {
      throw new ChampionshipApiError("unavailable");
    }
  }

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

  const tracer = trace.getTracer("squadra.server.quarkus-client");
  return tracer.startActiveSpan(
    "quarkus.request",
    {
      kind: SpanKind.CLIENT,
      attributes: { "http.request.method": method },
    },
    async (span) => {
      const traceHeaders: Record<string, string> = {};
      propagation.inject(context.active(), traceHeaders);
      const traceparent = Object.entries(traceHeaders).find(
        ([name]) => name.toLowerCase() === "traceparent",
      )?.[1];
      if (traceparent) headers.set("traceparent", traceparent);

      const timeout = AbortSignal.timeout(options.timeoutMs ?? 8_000);
      const signal = options.signal
        ? AbortSignal.any([timeout, options.signal])
        : timeout;
      const startedAt = performance.now();

      try {
        const response = await fetch(target, {
          method,
          headers,
          ...(options.body === undefined ? {} : { body: options.body }),
          cache: "no-store",
          opentelemetry: { propagateContext: false },
          signal,
        });
        recordUpstreamRequest(
          performance.now() - startedAt,
          method,
          response.status >= 400 ? "http_error" : "success",
        );
        span.setAttribute("http.response.status_code", response.status);
        if (response.status >= 500) {
          span.setStatus({ code: SpanStatusCode.ERROR });
        }
        return response;
      } catch {
        recordUpstreamRequest(
          performance.now() - startedAt,
          method,
          "unavailable",
        );
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw new ChampionshipApiError("unavailable");
      } finally {
        span.end();
      }
    },
  );
}
