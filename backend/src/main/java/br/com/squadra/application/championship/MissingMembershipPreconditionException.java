package br.com.squadra.application.championship;

public final class MissingMembershipPreconditionException extends RuntimeException {
  public MissingMembershipPreconditionException() {
    super("If-Match is required");
  }
}
