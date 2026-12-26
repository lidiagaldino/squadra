package br.com.squadra.resources.v1.roster.response;

import br.com.squadra.application.roster.query.model.RosterMembershipDetails;
import java.time.Instant;
import java.util.UUID;

public record RosterMembershipDetailsResponse(
    UUID membershipId,
    UUID athleteId,
    String fullName,
    Integer shirtNumber,
    Instant associatedAt,
    Instant removedAt,
    long version) {

  public static RosterMembershipDetailsResponse from(RosterMembershipDetails details) {
    var membership = details.membership();
    return new RosterMembershipDetailsResponse(
        membership.id(),
        membership.athleteId(),
        details.athleteName(),
        membership.shirtNumber(),
        membership.associatedAt(),
        membership.removedAt(),
        membership.version());
  }
}
