export class ChampionshipApiError extends Error {
  constructor(
    readonly kind:
      | "unauthenticated"
      | "not-found"
      | "forbidden"
      | "invalid"
      | "conflict"
      | "stale-version"
      | "precondition-required"
      | "unavailable",
    readonly code?: string,
  ) {
    super(kind);
    this.name = "ChampionshipApiError";
  }
}

export function mapResponseError(
  status: number,
  code?: string,
): ChampionshipApiError {
  if (status === 401) return new ChampionshipApiError("unauthenticated", code);
  if (status === 403) return new ChampionshipApiError("forbidden", code);
  if (status === 404) return new ChampionshipApiError("not-found", code);
  if (status === 400 || status === 422)
    return new ChampionshipApiError("invalid", code);
  if (status === 409) return new ChampionshipApiError("conflict", code);
  if (status === 412) return new ChampionshipApiError("stale-version", code);
  if (status === 428)
    return new ChampionshipApiError("precondition-required", code);
  return new ChampionshipApiError("unavailable", code);
}
