package br.com.squadra.application.championship;

public final class ChampionshipVersionConflictException extends RuntimeException {
  public ChampionshipVersionConflictException() {
    super("Championship version is stale");
  }
}
