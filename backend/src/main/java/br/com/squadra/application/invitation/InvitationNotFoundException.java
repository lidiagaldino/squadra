package br.com.squadra.application.invitation;

public final class InvitationNotFoundException extends RuntimeException {

  public InvitationNotFoundException() {
    super("invitation is unavailable");
  }
}
