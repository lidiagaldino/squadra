package br.com.squadra.application.championship;

public final class OwnerMembershipImmutableException extends RuntimeException {
  public OwnerMembershipImmutableException() {
    super("The championship owner membership is immutable");
  }
}
