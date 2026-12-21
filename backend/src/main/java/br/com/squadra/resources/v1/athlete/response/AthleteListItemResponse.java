package br.com.squadra.resources.v1.athlete.response;

import br.com.squadra.domain.athlete.Athlete;
import java.util.List;
import java.util.UUID;

public record AthleteListItemResponse(
    UUID id, String fullName, List<AthleteAssociationResponse> currentAssociations) {

  public AthleteListItemResponse {
    currentAssociations = List.copyOf(currentAssociations);
  }

  public static AthleteListItemResponse from(Athlete athlete) {
    return from(athlete, List.of());
  }

  public static AthleteListItemResponse from(
      Athlete athlete, List<AthleteAssociationResponse> currentAssociations) {
    return new AthleteListItemResponse(athlete.id(), athlete.fullName(), currentAssociations);
  }
}
