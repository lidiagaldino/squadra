package br.com.squadra.resources.v1.championship.response;

import br.com.squadra.application.championship.query.model.ChampionshipPage;
import java.util.List;

public record ChampionshipListResponse(
    List<ChampionshipListItemResponse> items, String nextCursor) {

  public ChampionshipListResponse {
    items = List.copyOf(items);
  }

  public static ChampionshipListResponse from(ChampionshipPage page) {
    return new ChampionshipListResponse(
        page.items().stream().map(ChampionshipListItemResponse::from).toList(), page.nextCursor());
  }
}
