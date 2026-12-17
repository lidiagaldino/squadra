package br.com.squadra.application.championship;

public final class InvalidMembershipChangeException extends RuntimeException {
  public InvalidMembershipChangeException() {
    super("The membership change is invalid");
  }
}
