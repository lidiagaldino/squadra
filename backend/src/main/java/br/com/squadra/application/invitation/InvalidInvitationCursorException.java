package br.com.squadra.application.invitation;

public final class InvalidInvitationCursorException extends RuntimeException {

  public InvalidInvitationCursorException() {
    super("cursor is malformed");
  }
}
