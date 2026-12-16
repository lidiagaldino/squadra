package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import br.com.squadra.domain.championship.Championship;
import br.com.squadra.domain.championship.ChampionshipStatus;
import java.time.Instant;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class ChampionshipDomainTest {

  private final Instant now = Instant.parse("2026-12-16T12:00:00Z");

  @Test
  void createsPrivateDraftAndNormalizesOptionalValues() {
    Championship championship = Championship.create(" Cup ", "  ", null, null, " ", null, now);

    assertEquals("Cup", championship.name());
    assertNull(championship.description());
    assertNull(championship.location());
    assertEquals(Championship.DEFAULT_TIME_ZONE, championship.timeZone());
    assertEquals(ChampionshipStatus.DRAFT, championship.status());
    assertFalse(championship.published());
    assertEquals(now, championship.createdAt());
  }

  @Test
  void acceptsOptionalFieldsAtTheirMaximumAndEqualStartAndEndDates() {
    Championship championship =
        Championship.create(
            "n".repeat(120),
            "d".repeat(2_000),
            LocalDate.of(2026, 4, 3),
            LocalDate.of(2026, 4, 3),
            "l".repeat(255),
            "America/Sao_Paulo",
            now);

    assertEquals(120, championship.name().length());
    assertEquals(2_000, championship.description().length());
    assertEquals(255, championship.location().length());
    assertEquals(championship.startDate(), championship.endDate());
  }

  @Test
  void rejectsInvalidNamesFieldLengthsDatePairsRangesAndTimeZones() {
    assertThrows(IllegalArgumentException.class, () -> create("  ", null, null, null, null));
    assertThrows(
        IllegalArgumentException.class, () -> create("n".repeat(121), null, null, null, null));
    assertThrows(
        IllegalArgumentException.class, () -> create("Cup", "d".repeat(2_001), null, null, null));
    assertThrows(
        IllegalArgumentException.class,
        () ->
            Championship.create(
                "Cup", null, null, null, "l".repeat(256), "America/Sao_Paulo", now));
    assertThrows(
        IllegalArgumentException.class, () -> create("Cup", null, LocalDate.now(), null, null));
    assertThrows(
        IllegalArgumentException.class,
        () -> create("Cup", null, LocalDate.of(2026, 4, 4), LocalDate.of(2026, 4, 3), null));
    assertThrows(
        IllegalArgumentException.class, () -> create("Cup", null, null, null, "Not/AZone"));
  }

  private Championship create(
      String name, String description, LocalDate start, LocalDate end, String timeZone) {
    return Championship.create(name, description, start, end, null, timeZone, now);
  }
}
