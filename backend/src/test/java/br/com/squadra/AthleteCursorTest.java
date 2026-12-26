package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import br.com.squadra.application.athlete.AthleteFailure;
import br.com.squadra.application.athlete.query.model.AthleteCursor;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AthleteCursorTest {

  @Test
  void encodesAndBindsCursorToChampionshipAndLiteralSearch() {
    UUID championshipId = UUID.randomUUID();
    UUID athleteId = UUID.randomUUID();
    String encoded = AthleteCursor.encode(championshipId, "ana_%", "ana souza", athleteId);
    var cursor = AthleteCursor.decode(encoded, championshipId, "ana_%");
    assertEquals(championshipId, cursor.championshipId());
    assertEquals("ana_%", cursor.canonicalQuery());
    assertEquals("ana souza", cursor.canonicalName());
    assertEquals(athleteId, cursor.id());
    assertThrows(
        AthleteFailure.class, () -> AthleteCursor.decode(encoded, UUID.randomUUID(), "ana_%"));
    assertThrows(AthleteFailure.class, () -> AthleteCursor.decode(encoded, championshipId, "ana"));
  }

  @Test
  void rejectsMalformedOrNonCanonicalCursorValues() {
    UUID championshipId = UUID.randomUUID();
    assertThrows(AthleteFailure.class, () -> AthleteCursor.decode("invalid", championshipId, null));
    assertThrows(AthleteFailure.class, () -> AthleteCursor.decode("v1_@@", championshipId, null));
    assertThrows(
        AthleteFailure.class,
        () -> AthleteCursor.decode("v1_" + "a".repeat(2050), championshipId, null));
    assertThrows(
        AthleteFailure.class,
        () ->
            AthleteCursor.decode(
                AthleteCursor.encode(championshipId, null, "Upper Name", UUID.randomUUID()),
                championshipId,
                null));
  }
}
