package br.com.squadra.application.invitation;

public final class InvalidInvitationPageSizeException extends RuntimeException {

  public InvalidInvitationPageSizeException() {
    super("page size is outside the supported range");
  }
}
