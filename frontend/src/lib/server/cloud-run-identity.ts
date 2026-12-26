import "server-only";

const metadataIdentityUrl =
  "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity";
const refreshSkewMs = 60_000;

type CachedIdentityToken = {
  audience: string;
  expiresAt: number;
  token: string;
};

let cachedIdentityToken: CachedIdentityToken | null = null;

function tokenExpiry(token: string): number {
  const payload = token.split(".")[1];
  if (!payload) throw new Error("Invalid Cloud Run identity token");

  let value: unknown;
  try {
    value = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    throw new Error("Invalid Cloud Run identity token");
  }

  if (
    typeof value !== "object" ||
    value === null ||
    !("exp" in value) ||
    typeof value.exp !== "number" ||
    !Number.isFinite(value.exp)
  ) {
    throw new Error("Invalid Cloud Run identity token");
  }

  return value.exp * 1_000;
}

export async function getCloudRunIdentityToken(
  audience: string,
): Promise<string> {
  const expiresAt = cachedIdentityToken?.expiresAt ?? 0;
  if (
    cachedIdentityToken?.audience === audience &&
    expiresAt > Date.now() + refreshSkewMs
  ) {
    return cachedIdentityToken.token;
  }

  const metadataUrl = new URL(metadataIdentityUrl);
  metadataUrl.searchParams.set("audience", audience);
  const response = await fetch(metadataUrl, {
    headers: { "Metadata-Flavor": "Google" },
    cache: "no-store",
    opentelemetry: { propagateContext: false },
    signal: AbortSignal.timeout(1_500),
  });
  if (!response.ok) throw new Error("Cloud Run identity is unavailable");

  const token = (await response.text()).trim();
  const tokenExpiresAt = tokenExpiry(token);
  if (tokenExpiresAt <= Date.now() + refreshSkewMs) {
    throw new Error("Cloud Run identity token expires too soon");
  }

  cachedIdentityToken = { audience, expiresAt: tokenExpiresAt, token };
  return token;
}
