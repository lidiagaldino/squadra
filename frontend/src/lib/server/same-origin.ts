export function isSameOriginBffRequest(request: Request): boolean {
  let expected: URL;
  try {
    expected = new URL(process.env.APP_BASE_URL ?? "http://localhost:3000");
  } catch {
    return false;
  }

  if (!["http:", "https:"].includes(expected.protocol)) return false;

  const originHeader = request.headers.get("origin");
  if (originHeader !== null) {
    try {
      if (new URL(originHeader).origin !== expected.origin) return false;
    } catch {
      return false;
    }
  }

  const hostHeader = request.headers.get("host");
  if (
    hostHeader !== null &&
    hostHeader.toLowerCase() !== expected.host.toLowerCase()
  ) {
    return false;
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  if (
    fetchSite !== null &&
    fetchSite !== "same-origin" &&
    fetchSite !== "none"
  ) {
    return false;
  }

  return true;
}
