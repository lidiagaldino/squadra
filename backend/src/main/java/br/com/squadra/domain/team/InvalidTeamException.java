package br.com.squadra.domain.team;

public final class InvalidTeamException extends RuntimeException {

  public InvalidTeamException() {
    super("Team name must contain 2 to 100 characters after normalization");
  }
}
