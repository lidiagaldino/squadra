package br.com.squadra.application.championship;

public final class MembershipConcurrency {

  private MembershipConcurrency() {}

  public static long expectedVersion(MembershipVersionPrecondition precondition) {
    if (precondition == null
        || precondition.state() == MembershipVersionPrecondition.State.MISSING) {
      throw new MissingMembershipPreconditionException();
    }
    if (precondition.state() == MembershipVersionPrecondition.State.MALFORMED) {
      throw new InvalidMembershipPreconditionException();
    }
    return precondition.version();
  }
}
