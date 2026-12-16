package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import br.com.squadra.domain.user.User;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class UserDomainTest {

  @Test
  void allowsMissingOptionalProfileClaims() {
    User user =
        new User(UUID.randomUUID(), "https://issuer.example", "subject", null, null, Instant.now());

    assertNull(user.email());
    assertNull(user.displayName());
  }

  @Test
  void requiresIssuerAndSubjectWithoutNormalizingIdentityValues() {
    User user =
        new User(
            UUID.randomUUID(),
            "https://issuer.example/",
            "provider|Subject",
            null,
            null,
            Instant.now());

    assertEquals("https://issuer.example/", user.issuer());
    assertEquals("provider|Subject", user.subject());
    assertThrows(
        IllegalArgumentException.class,
        () -> new User(UUID.randomUUID(), " ", "subject", null, null, Instant.now()));
    assertThrows(
        IllegalArgumentException.class,
        () -> new User(UUID.randomUUID(), "issuer", "", null, null, Instant.now()));
  }
}
