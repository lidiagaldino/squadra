package br.com.squadra.application.invitation;

public final class InvalidInvitationStatusException extends RuntimeException {

  public InvalidInvitationStatusException() {
    super("invitation status filter is invalid");
  }
}
