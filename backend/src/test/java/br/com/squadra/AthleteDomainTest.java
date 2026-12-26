package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import br.com.squadra.domain.athlete.Athlete;
import br.com.squadra.domain.athlete.InvalidAthleteException;
import br.com.squadra.domain.athlete.InvalidAthleteQueryException;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AthleteDomainTest {

  private static final Instant NOW = Instant.parse("2026-12-20T12:00:00Z");

  @Test
  void normalizesUnicodeWhitespaceAndPreservesDisplayName() {
    var athlete = Athlete.create(UUID.randomUUID(), UUID.randomUUID(), "  Ana\t  SOUZA ", NOW);
    assertEquals("Ana SOUZA", athlete.fullName());
    assertEquals("ana souza", athlete.canonicalName());
    assertEquals(
        "Ação",
        Athlete.create(UUID.randomUUID(), athlete.championshipId(), "Ação", NOW).fullName());
    assertEquals(
        "😀x", Athlete.create(UUID.randomUUID(), athlete.championshipId(), "😀x", NOW).fullName());
  }

  @Test
  void validatesUnicodeCodePointLengthAndRecordInvariants() {
    assertEquals(
        120,
        Athlete.create(UUID.randomUUID(), UUID.randomUUID(), "😀".repeat(120), NOW)
            .fullName()
            .codePointCount(0, "😀".repeat(120).length()));
    assertThrows(
        InvalidAthleteException.class,
        () -> Athlete.create(UUID.randomUUID(), UUID.randomUUID(), "x", NOW));
    assertThrows(
        InvalidAthleteException.class,
        () -> Athlete.create(UUID.randomUUID(), UUID.randomUUID(), "😀".repeat(121), NOW));
    assertThrows(
        InvalidAthleteException.class,
        () -> Athlete.create(UUID.randomUUID(), UUID.randomUUID(), " \t ", NOW));
    assertThrows(
        IllegalArgumentException.class,
        () ->
            new Athlete(
                UUID.randomUUID(), UUID.randomUUID(), " Ana  Souza", "ana souza", NOW, NOW, 0));
  }

  @Test
  void normalizesSearchAndPreservesIdentityOnRename() {
    var athlete = Athlete.create(UUID.randomUUID(), UUID.randomUUID(), "Ana Souza", NOW);
    var renamed = athlete.rename(" AÇÃO   SOUZA ", NOW.plusSeconds(4));
    assertEquals("a_b%", Athlete.normalizeSearchQuery(" A_B% "));
    assertEquals("ação", Athlete.normalizeSearchQuery("AÇÃO"));
    assertEquals(100, Athlete.normalizeSearchQuery("x".repeat(100)).length());
    assertThrows(InvalidAthleteQueryException.class, () -> Athlete.normalizeSearchQuery(" "));
    assertThrows(
        InvalidAthleteQueryException.class, () -> Athlete.normalizeSearchQuery("x".repeat(101)));
    assertEquals(athlete.id(), renamed.id());
    assertEquals(athlete.championshipId(), renamed.championshipId());
    assertEquals("AÇÃO SOUZA", renamed.fullName());
    assertEquals(athlete.createdAt(), renamed.createdAt());
    assertEquals(0, renamed.version());
    assertEquals(2, renamed.withVersion(2).version());
  }

  @Test
  void publicDisclosureAuthorizationDefaultsPrivateAndRecordsTransitions() {
    UUID athleteId = UUID.randomUUID();
    UUID championshipId = UUID.randomUUID();
    UUID actorId = UUID.randomUUID();
    var athlete = Athlete.create(athleteId, championshipId, "Ana Souza", NOW);
    assertFalse(athlete.publicRosterAuthorized());
    assertEquals(null, athlete.publicRosterAuthorizationChangedBy());
    assertEquals(null, athlete.publicRosterAuthorizationChangedAt());

    var granted = athlete.changePublicRosterAuthorization(true, actorId, NOW.plusSeconds(3));
    assertTrue(granted.publicRosterAuthorized());
    assertEquals(actorId, granted.publicRosterAuthorizationChangedBy());
    assertEquals(NOW.plusSeconds(3), granted.publicRosterAuthorizationChangedAt());
    assertEquals(athlete.id(), granted.id());
    assertEquals(athlete.version(), granted.version());

    var revoked = granted.changePublicRosterAuthorization(false, athleteId, NOW.plusSeconds(8));
    assertFalse(revoked.publicRosterAuthorized());
    assertEquals(athleteId, revoked.publicRosterAuthorizationChangedBy());
    assertEquals(NOW.plusSeconds(8), revoked.publicRosterAuthorizationChangedAt());
    assertEquals(athleteId, revoked.rename("Ana Souza Lima", NOW.plusSeconds(9)).id());
    assertEquals(
        athleteId,
        revoked.rename("Ana Souza Lima", NOW.plusSeconds(9)).publicRosterAuthorizationChangedBy());

    assertThrows(
        IllegalArgumentException.class,
        () ->
            new Athlete(
                athleteId,
                championshipId,
                "Ana Souza",
                "ana souza",
                NOW,
                NOW,
                0,
                true,
                actorId,
                null));
  }
}
