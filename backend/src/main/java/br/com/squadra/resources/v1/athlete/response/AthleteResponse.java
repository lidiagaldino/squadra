package br.com.squadra.resources.v1.athlete.response;

import br.com.squadra.domain.athlete.Athlete;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record AthleteResponse(
    UUID id,
    UUID championshipId,
    String fullName,
    Instant createdAt,
    Instant updatedAt,
    long version,
    boolean publicRosterAuthorized,
    List<AthleteAssociationResponse> currentAssociations) {

  public AthleteResponse {
    currentAssociations = List.copyOf(currentAssociations);
  }

  public static AthleteResponse from(Athlete athlete) {
    return from(athlete, List.of());
  }

  public static AthleteResponse from(
      Athlete athlete, List<AthleteAssociationResponse> currentAssociations) {
    return new AthleteResponse(
        athlete.id(),
        athlete.championshipId(),
        athlete.fullName(),
        athlete.createdAt(),
        athlete.updatedAt(),
        athlete.version(),
        athlete.publicRosterAuthorized(),
        currentAssociations);
  }
}
