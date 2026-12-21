package br.com.squadra.resources.v1.athlete.response;

import br.com.squadra.application.athlete.query.model.AthletePage;
import br.com.squadra.application.roster.query.model.CurrentAthleteAssociation;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record AthleteListResponse(List<AthleteListItemResponse> items, String nextCursor) {

  public AthleteListResponse {
    items = List.copyOf(items);
  }

  public static AthleteListResponse from(AthletePage page) {
    return new AthleteListResponse(
        page.items().stream().map(AthleteListItemResponse::from).toList(), page.nextCursor());
  }

  public static AthleteListResponse from(
      AthletePage page, Map<UUID, List<CurrentAthleteAssociation>> associations) {
    return new AthleteListResponse(
        page.items().stream()
            .map(athlete ->
                AthleteListItemResponse.from(
                    athlete,
                    associations.getOrDefault(athlete.id(), List.of()).stream()
                        .map(AthleteAssociationResponse::from)
                        .toList()))
            .toList(),
        page.nextCursor());
  }
}
