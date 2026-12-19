package br.com.squadra.domain.team;

public final class InvalidTeamQueryException extends RuntimeException {

  public InvalidTeamQueryException() {
    super("Team search query must contain 1 to 100 characters");
  }
}
