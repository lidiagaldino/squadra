package br.com.squadra.resources.v1.roster.response;

import br.com.squadra.application.roster.query.model.RosterListItem;
import java.time.Instant;
import java.util.UUID;

public record RosterListItemResponse(
    UUID membershipId,
    UUID athleteId,
    String fullName,
    Integer shirtNumber,
    Instant associatedAt,
    long version) {

  public static RosterListItemResponse from(RosterListItem item) {
    return new RosterListItemResponse(
        item.membership().id(),
        item.membership().athleteId(),
        item.athleteName(),
        item.membership().shirtNumber(),
        item.membership().associatedAt(),
        item.membership().version());
  }
}
