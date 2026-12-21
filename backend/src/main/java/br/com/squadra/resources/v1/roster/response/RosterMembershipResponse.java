package br.com.squadra.resources.v1.roster.response;

import br.com.squadra.domain.roster.TeamRosterMembership;
import java.time.Instant;
import java.util.UUID;

public record RosterMembershipResponse(
    UUID membershipId,
    UUID championshipId,
    UUID categoryId,
    UUID teamId,
    UUID athleteId,
    Integer shirtNumber,
    Instant associatedAt,
    Instant removedAt,
    long version) {

  public static RosterMembershipResponse from(TeamRosterMembership membership) {
    return new RosterMembershipResponse(
        membership.id(),
        membership.championshipId(),
        membership.categoryId(),
        membership.teamId(),
        membership.athleteId(),
        membership.shirtNumber(),
        membership.associatedAt(),
        membership.removedAt(),
        membership.version());
  }
}
