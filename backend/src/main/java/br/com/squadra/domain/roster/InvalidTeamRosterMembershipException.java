package br.com.squadra.domain.roster;

public final class InvalidTeamRosterMembershipException extends RuntimeException {

  public InvalidTeamRosterMembershipException() {
    super("Team roster membership is invalid");
  }
}
