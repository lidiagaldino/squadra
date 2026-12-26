package br.com.squadra.application.roster;

public final class RosterFailure extends RuntimeException {

  public enum Code {
    NOT_FOUND,
    INVALID_PAGE_SIZE,
    INVALID_CURSOR,
    INVALID_QUERY,
    INVALID_SHIRT_NUMBER,
    INVALID_JUSTIFICATION,
    VERSION_STALE,
    ATHLETE_ALREADY_ASSOCIATED_IN_CATEGORY,
    SHIRT_NUMBER_ALREADY_ASSIGNED,
    MEMBERSHIP_INACTIVE,
    INVALID_TRANSFER_TARGET
  }

  private final Code code;

  public RosterFailure(Code code) {
    super("Roster operation failed: " + code);
    this.code = code;
  }

  public Code code() {
    return code;
  }
}
