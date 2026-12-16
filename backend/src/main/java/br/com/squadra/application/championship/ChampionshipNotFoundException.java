package br.com.squadra.application.championship;

public final class ChampionshipNotFoundException extends RuntimeException {
  public ChampionshipNotFoundException() {
    super("Championship not found");
  }
}
