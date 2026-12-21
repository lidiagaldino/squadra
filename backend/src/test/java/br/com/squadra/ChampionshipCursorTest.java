package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import br.com.squadra.application.championship.InvalidChampionshipCursorException;
import br.com.squadra.application.championship.member.query.model.ChampionshipCursor;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ChampionshipCursorTest {

  @Test
  void encodesAndDecodesAnExactStableOrderingPosition() {
    Instant createdAt = Instant.parse("2026-12-16T12:00:00.123456Z");
    UUID id = UUID.fromString("fefe0000-0000-0000-0000-000000000001");

    ChampionshipCursor decoded =
        ChampionshipCursor.decode(ChampionshipCursor.encode(createdAt, id));

    assertEquals(createdAt, decoded.createdAt());
    assertEquals(id, decoded.id());
  }

  @Test
  void rejectsCursorsWithInvalidPrefixPayloadOrNonCanonicalValues() {
    assertThrows(InvalidChampionshipCursorException.class, () -> ChampionshipCursor.decode(""));
    assertThrows(
        InvalidChampionshipCursorException.class, () -> ChampionshipCursor.decode("v1_%%%"));
    assertThrows(
        InvalidChampionshipCursorException.class,
        () ->
            ChampionshipCursor.decode(
                "v2_" + ChampionshipCursor.encode(Instant.EPOCH, UUID.randomUUID())));
    assertThrows(
        InvalidChampionshipCursorException.class,
        () -> ChampionshipCursor.decode("v1_" + "A".repeat(300)));
  }
}
