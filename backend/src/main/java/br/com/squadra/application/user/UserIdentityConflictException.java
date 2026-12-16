package br.com.squadra.application.user;

public final class UserIdentityConflictException extends RuntimeException {

  public UserIdentityConflictException() {
    super("The external identity already exists");
  }
}
