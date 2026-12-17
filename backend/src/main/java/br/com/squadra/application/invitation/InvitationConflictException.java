package br.com.squadra.application.invitation;

public final class InvitationConflictException extends RuntimeException {

  public InvitationConflictException() {
    super("invitation state conflict");
  }
}
