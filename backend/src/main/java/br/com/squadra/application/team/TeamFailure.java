package br.com.squadra.application.team;

public final class TeamFailure extends RuntimeException {

  public enum Code {
    NAME_ALREADY_EXISTS,
    NOT_FOUND,
    CATEGORY_NOT_FOUND,
    HAS_DEPENDENCIES,
    VERSION_STALE,
    INVALID_QUERY,
    INVALID_CURSOR,
    INVALID_PAGE_SIZE,
    INVALID_JUSTIFICATION
  }

  private final Code code;

  public TeamFailure(Code code) {
    super("Team operation failed: " + code);
    this.code = code;
  }

  public Code code() {
    return code;
  }
}
