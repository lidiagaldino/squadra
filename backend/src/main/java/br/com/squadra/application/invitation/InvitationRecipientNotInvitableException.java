package br.com.squadra.application.invitation;

public final class InvitationRecipientNotInvitableException extends RuntimeException {

  public InvitationRecipientNotInvitableException() {
    super("recipient is not eligible for a championship invitation");
  }
}
