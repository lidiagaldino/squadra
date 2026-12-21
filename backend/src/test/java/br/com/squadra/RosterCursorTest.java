package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import br.com.squadra.application.roster.RosterFailure;
import br.com.squadra.application.roster.query.model.RosterCursor;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class RosterCursorTest {

  private final UUID championshipId = UUID.randomUUID();
  private final UUID categoryId = UUID.randomUUID();
  private final UUID teamId = UUID.randomUUID();
  private final UUID membershipId = UUID.randomUUID();

  @Test
  void opaqueCursorRoundTripsAndBindsChampionshipTeamAndLiteralQuery() {
    String encoded =
        RosterCursor.encode(championshipId, categoryId, teamId, "a_10%", "águias fc", membershipId);

    RosterCursor decoded =
        RosterCursor.decode(encoded, championshipId, categoryId, teamId, "a_10%");

    assertEquals(championshipId, decoded.championshipId());
    assertEquals(categoryId, decoded.categoryId());
    assertEquals(teamId, decoded.teamId());
    assertEquals("a_10%", decoded.canonicalQuery());
    assertEquals("águias fc", decoded.canonicalName());
    assertEquals(membershipId, decoded.membershipId());
    assertThrows(
        RosterFailure.class,
        () -> RosterCursor.decode(encoded, championshipId, categoryId, teamId, "other"));
    assertThrows(
        RosterFailure.class,
        () -> RosterCursor.decode(encoded, championshipId, categoryId, UUID.randomUUID(), "a_10%"));
  }

  @Test
  void rejectsMalformedAndNonCanonicalCursorValues() {
    assertThrows(
        RosterFailure.class,
        () -> RosterCursor.decode("v1_%%%", championshipId, categoryId, teamId, null));
    assertThrows(
        RosterFailure.class,
        () -> RosterCursor.decode("v2_abc", championshipId, categoryId, teamId, null));
    String invalidName =
        RosterCursor.encode(
            championshipId, categoryId, teamId, null, " not normalized ", membershipId);
    assertThrows(
        RosterFailure.class,
        () -> RosterCursor.decode(invalidName, championshipId, categoryId, teamId, null));
  }
}
