package br.com.squadra.application.championship;

public final class InvalidMembershipPreconditionException extends RuntimeException {
  public InvalidMembershipPreconditionException() {
    super("If-Match must contain one strong membership version tag");
  }
}
