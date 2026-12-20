package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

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
}
