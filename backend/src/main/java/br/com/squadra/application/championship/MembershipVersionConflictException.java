package br.com.squadra.application.championship;

public final class MembershipVersionConflictException extends RuntimeException {
  public MembershipVersionConflictException() {
    super("The championship membership version is stale");
  }
}
