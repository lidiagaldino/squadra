package br.com.squadra.application.category;

public final class CategoryFailure extends RuntimeException {

  public enum Code {
    NAME_ALREADY_EXISTS,
    NOT_FOUND,
    HAS_DEPENDENCIES,
    VERSION_STALE,
    INVALID_QUERY,
    INVALID_CURSOR,
    INVALID_PAGE_SIZE,
    INVALID_JUSTIFICATION
  }

  private final Code code;

  public CategoryFailure(Code code) {
    super("Category operation failed: " + code);
    this.code = code;
  }

  public Code code() {
    return code;
  }
}
