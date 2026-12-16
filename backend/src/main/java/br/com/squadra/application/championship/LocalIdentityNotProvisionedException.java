package br.com.squadra.application.championship;

public final class LocalIdentityNotProvisionedException extends RuntimeException {
  public LocalIdentityNotProvisionedException() {
    super("The authenticated local identity has not been provisioned");
  }
}
