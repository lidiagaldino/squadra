package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import br.com.squadra.domain.roster.InvalidTeamRosterMembershipException;
import br.com.squadra.domain.roster.TeamRosterMembership;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class TeamRosterMembershipTest {

  private static final Instant ASSOCIATED_AT = Instant.parse("2026-12-20T10:00:00Z");

  @Test
  void createsActiveMembershipWithOptionalBoundaryNumbers() {
    TeamRosterMembership withoutNumber = membership(null);
    TeamRosterMembership minimum = membership(0);
    TeamRosterMembership maximum = membership(99);

    assertTrue(withoutNumber.active());
    assertEquals(0, minimum.shirtNumber());
    assertEquals(99, maximum.shirtNumber());
    assertEquals(0, maximum.version());
  }

  @Test
  void editsOnlyActiveMembershipAndPreservesAssociationIdentityAndPeriod() {
    TeamRosterMembership original = membership(4);
    TeamRosterMembership edited = original.withShirtNumber(99);

    assertEquals(original.id(), edited.id());
    assertEquals(original.associatedAt(), edited.associatedAt());
    assertEquals(99, edited.shirtNumber());
    assertThrows(InvalidTeamRosterMembershipException.class, () -> original.withShirtNumber(-1));
    assertThrows(InvalidTeamRosterMembershipException.class, () -> original.withShirtNumber(100));
    assertThrows(
        InvalidTeamRosterMembershipException.class,
        () -> original.remove(ASSOCIATED_AT.minusSeconds(1)));
  }

  @Test
  void removalPreservesAssociationAndShirtHistoryAndCannotBeRepeated() {
    TeamRosterMembership original = membership(12);
    TeamRosterMembership removed = original.remove(ASSOCIATED_AT);

    assertFalse(removed.active());
    assertEquals(original.id(), removed.id());
    assertEquals(original.shirtNumber(), removed.shirtNumber());
    assertEquals(original.associatedAt(), removed.associatedAt());
    assertEquals(ASSOCIATED_AT, removed.removedAt());
    assertThrows(InvalidTeamRosterMembershipException.class, () -> removed.remove(ASSOCIATED_AT));
    assertThrows(InvalidTeamRosterMembershipException.class, () -> removed.withShirtNumber(13));
  }

  @Test
  void rejectsInvalidPeriodAndVersion() {
    assertThrows(
        InvalidTeamRosterMembershipException.class,
        () ->
            new TeamRosterMembership(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                null,
                ASSOCIATED_AT,
                ASSOCIATED_AT.minusSeconds(1),
                0));
    assertThrows(
        InvalidTeamRosterMembershipException.class,
        () ->
            new TeamRosterMembership(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                null,
                ASSOCIATED_AT,
                null,
                -1));
  }

  private TeamRosterMembership membership(Integer shirtNumber) {
    return TeamRosterMembership.associate(
        UUID.randomUUID(),
        UUID.randomUUID(),
        UUID.randomUUID(),
        UUID.randomUUID(),
        UUID.randomUUID(),
        shirtNumber,
        ASSOCIATED_AT);
  }
}
