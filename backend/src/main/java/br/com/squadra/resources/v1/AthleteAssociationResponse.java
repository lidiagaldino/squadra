package br.com.squadra.resources.v1;

import br.com.squadra.application.roster.CurrentAthleteAssociation;
import java.util.UUID;

public record AthleteAssociationResponse(
    UUID categoryId, String categoryName, UUID teamId, String teamName, Integer shirtNumber) {

  public static AthleteAssociationResponse from(CurrentAthleteAssociation association) {
    return new AthleteAssociationResponse(
        association.categoryId(),
        association.categoryName(),
        association.teamId(),
        association.teamName(),
        association.shirtNumber());
  }
}
