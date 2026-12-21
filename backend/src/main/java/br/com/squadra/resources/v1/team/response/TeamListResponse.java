package br.com.squadra.resources.v1.team.response;

import br.com.squadra.application.team.query.model.TeamPage;
import java.util.List;

public record TeamListResponse(List<TeamResponse> items, String nextCursor) {

  public TeamListResponse {
    items = List.copyOf(items);
  }

  public static TeamListResponse from(TeamPage page) {
    return new TeamListResponse(
        page.items().stream().map(TeamResponse::from).toList(), page.nextCursor());
  }
}
