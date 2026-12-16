package br.com.squadra.domain.user;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public record User(
    UUID id, String issuer, String subject, String email, String displayName, Instant createdAt) {

  public User {
    Objects.requireNonNull(id, "id is required");
    requireIdentityPart(issuer, "issuer");
    requireIdentityPart(subject, "subject");
    Objects.requireNonNull(createdAt, "createdAt is required");
  }

  private static void requireIdentityPart(String value, String name) {
    if (value == null || value.isBlank()) {
      throw new IllegalArgumentException(name + " is required");
    }
  }
}
