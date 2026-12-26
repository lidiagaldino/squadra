package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import br.com.squadra.application.team.TeamFailure;
import br.com.squadra.application.team.query.model.TeamCursor;
import br.com.squadra.domain.team.InvalidTeamException;
import br.com.squadra.domain.team.InvalidTeamQueryException;
import br.com.squadra.domain.team.Team;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class TeamDomainTest {

  @Test
  void normalizesNamesAndValidatesCodePointLimits() {
    var now = Instant.parse("2026-12-18T12:00:00Z");
    var championshipId = UUID.randomUUID();
    var categoryId = UUID.randomUUID();
    var team = Team.create(UUID.randomUUID(), championshipId, categoryId, "  Águias   FC ", now);

    assertEquals("Águias FC", team.name());
    assertEquals("águias fc", team.canonicalName());
    assertEquals(
        "x".repeat(100),
        Team.create(UUID.randomUUID(), championshipId, categoryId, "x".repeat(100), now).name());
    assertThrows(
        InvalidTeamException.class,
        () -> Team.create(UUID.randomUUID(), championshipId, categoryId, "x", now));
    assertThrows(
        InvalidTeamException.class,
        () -> Team.create(UUID.randomUUID(), championshipId, categoryId, "x".repeat(101), now));
    assertThrows(
        InvalidTeamException.class,
        () -> Team.create(UUID.randomUUID(), championshipId, categoryId, "  ", now));
  }

  @Test
  void searchNormalizationAndOpaqueCursorBindAllFilters() {
    var championshipId = UUID.randomUUID();
    var categoryId = UUID.randomUUID();
    var otherCategoryId = UUID.randomUUID();
    var teamId = UUID.randomUUID();

    assertEquals("ação _%", Team.normalizeSearchQuery("  AÇÃO   _% "));
    assertEquals("x", Team.normalizeSearchQuery("x"));
    assertEquals("x".repeat(100), Team.normalizeSearchQuery("x".repeat(100)));
    assertEquals(null, Team.normalizeSearchQuery(null));
    assertThrows(InvalidTeamQueryException.class, () -> Team.normalizeSearchQuery(" "));
    assertThrows(InvalidTeamQueryException.class, () -> Team.normalizeSearchQuery("x".repeat(101)));

    var cursor = TeamCursor.encode(championshipId, categoryId, "ação _%", "águia fc", teamId);
    var decoded = TeamCursor.decode(cursor, championshipId, categoryId, "ação _%");
    assertEquals("águia fc", decoded.canonicalName());
    assertEquals(teamId, decoded.id());
    assertThrows(
        TeamFailure.class,
        () -> TeamCursor.decode(cursor, UUID.randomUUID(), categoryId, "ação _%"));
    assertThrows(
        TeamFailure.class,
        () -> TeamCursor.decode(cursor, championshipId, otherCategoryId, "ação _%"));
    assertThrows(
        TeamFailure.class,
        () -> TeamCursor.decode(cursor, championshipId, categoryId, "different"));
    assertThrows(
        TeamFailure.class,
        () -> TeamCursor.decode("v1_invalid", championshipId, categoryId, "ação _%"));
    assertThrows(
        TeamFailure.class, () -> TeamCursor.decode("v1_%", championshipId, categoryId, "ação _%"));
  }
}
