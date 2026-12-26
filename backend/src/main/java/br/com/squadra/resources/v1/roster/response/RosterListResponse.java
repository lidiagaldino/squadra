package br.com.squadra.resources.v1.roster.response;

import br.com.squadra.application.roster.query.model.RosterPage;
import java.util.List;

public record RosterListResponse(List<RosterListItemResponse> items, String nextCursor) {

  public RosterListResponse {
    items = List.copyOf(items);
  }

  public static RosterListResponse from(RosterPage page) {
    return new RosterListResponse(
        page.items().stream().map(RosterListItemResponse::from).toList(), page.nextCursor());
  }
}
