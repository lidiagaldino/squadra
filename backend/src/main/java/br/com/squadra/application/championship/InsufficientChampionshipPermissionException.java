package br.com.squadra.application.championship;

public final class InsufficientChampionshipPermissionException extends RuntimeException {
  public InsufficientChampionshipPermissionException() {
    super("Membership does not permit this operation");
  }
}
