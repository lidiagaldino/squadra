package br.com.squadra.application.athlete;

public final class AthleteFailure extends RuntimeException {

  public enum Code {
    NOT_FOUND,
    INVALID_PAGE_SIZE,
    INVALID_CURSOR,
    INVALID_QUERY,
    INVALID_JUSTIFICATION,
    VERSION_STALE,
    HAS_DEPENDENCIES
  }

  private final Code code;

  public AthleteFailure(Code code) {
    super(code.name());
    this.code = code;
  }

  public Code code() {
    return code;
  }
}
