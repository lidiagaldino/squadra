package br.com.squadra.application.user.model;

import java.util.Objects;

public record AuthenticatedIdentity(
    String issuer, String subject, String email, String displayName) {

  public AuthenticatedIdentity {
    Objects.requireNonNull(issuer, "issuer is required");
    Objects.requireNonNull(subject, "subject is required");
    if (issuer.isBlank() || subject.isBlank()) {
      throw new IllegalArgumentException("issuer and subject must not be blank");
    }
  }
}
