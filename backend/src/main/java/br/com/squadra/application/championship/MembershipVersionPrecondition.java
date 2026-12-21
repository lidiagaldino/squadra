package br.com.squadra.application.championship;

/** A transport-neutral result of parsing a required resource version precondition. */
public record MembershipVersionPrecondition(State state, long version) {

  public enum State {
    PRESENT,
    MISSING,
    MALFORMED
  }

  public MembershipVersionPrecondition {
    if (state == null) throw new IllegalArgumentException("state is required");
    if (state == State.PRESENT && version < 0) {
      throw new IllegalArgumentException("version must not be negative");
    }
    if (state != State.PRESENT && version != 0) {
      throw new IllegalArgumentException("missing or malformed preconditions have no version");
    }
  }

  public static MembershipVersionPrecondition present(long version) {
    return new MembershipVersionPrecondition(State.PRESENT, version);
  }

  public static MembershipVersionPrecondition missing() {
    return new MembershipVersionPrecondition(State.MISSING, 0);
  }

  public static MembershipVersionPrecondition malformed() {
    return new MembershipVersionPrecondition(State.MALFORMED, 0);
  }
}
