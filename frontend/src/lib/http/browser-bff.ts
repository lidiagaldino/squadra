function isSafeBffPath(path: string): boolean {
  if (
    !path.startsWith("/api/v1/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    path.includes("#")
  ) {
    return false;
  }

  const pathname = path.split("?", 1)[0] ?? "";
  try {
    return pathname.split("/").every((segment) => {
      const decoded = decodeURIComponent(segment);
      return decoded !== "." && decoded !== ".." && !decoded.includes("/");
    });
  } catch {
    return false;
  }
}

/** Sends browser requests only to same-origin, explicitly named Next.js BFF paths. */
export async function fetchBff(path: string): Promise<Response> {
  if (!isSafeBffPath(path)) {
    throw new TypeError(
      "BFF requests require an allowlisted same-origin path.",
    );
  }

  return fetch(path, {
    method: "GET",
    headers: { Accept: "application/json" },
    credentials: "same-origin",
    cache: "no-store",
  });
}
