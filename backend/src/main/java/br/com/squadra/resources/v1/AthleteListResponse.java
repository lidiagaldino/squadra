package br.com.squadra.resources.v1;

import br.com.squadra.application.athlete.AthletePage;
import java.util.List;

public record AthleteListResponse(List<AthleteListItemResponse> items, String nextCursor) {

  public AthleteListResponse {
    items = List.copyOf(items);
  }

  public static AthleteListResponse from(AthletePage page) {
    return new AthleteListResponse(
        page.items().stream().map(AthleteListItemResponse::from).toList(), page.nextCursor());
  }
}
