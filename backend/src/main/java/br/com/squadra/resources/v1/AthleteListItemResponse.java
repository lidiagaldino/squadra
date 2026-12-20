package br.com.squadra.resources.v1;

import br.com.squadra.domain.athlete.Athlete;
import java.util.List;
import java.util.UUID;

public record AthleteListItemResponse(
    UUID id, String fullName, List<AthleteAssociationResponse> currentAssociations) {

  public AthleteListItemResponse {
    currentAssociations = List.copyOf(currentAssociations);
  }

  public static AthleteListItemResponse from(Athlete athlete) {
    // V012 introduces roster persistence; until then there are no stored associations to project.
    return new AthleteListItemResponse(athlete.id(), athlete.fullName(), List.of());
  }
}
