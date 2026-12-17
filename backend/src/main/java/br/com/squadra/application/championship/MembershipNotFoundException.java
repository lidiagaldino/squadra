package br.com.squadra.application.championship;

public final class MembershipNotFoundException extends RuntimeException {
  public MembershipNotFoundException() {
    super("Championship member was not found");
  }
}
