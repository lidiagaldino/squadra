package br.com.squadra.resources.v1;

import br.com.squadra.application.championship.ChampionshipMemberPage;
import java.util.List;

public record ChampionshipMemberListResponse(
    List<ChampionshipMemberResponse> items, String nextCursor) {

  public ChampionshipMemberListResponse {
    items = List.copyOf(items);
  }

  public static ChampionshipMemberListResponse from(ChampionshipMemberPage page) {
    return new ChampionshipMemberListResponse(
        page.items().stream().map(ChampionshipMemberResponse::from).toList(), page.nextCursor());
  }
}
