package br.com.squadra.domain.invitation;

public final class InvalidInvitationTransitionException extends RuntimeException {

  public InvalidInvitationTransitionException() {
    super("invitation state transition is not allowed");
  }
}
