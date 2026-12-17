package br.com.squadra.resources.v1;

import br.com.squadra.application.invitation.ChampionshipInvitationSummary;
import br.com.squadra.application.invitation.InvitationPage;
import java.util.List;

public record ChampionshipInvitationListResponse(
    List<ChampionshipInvitationResponse> items, String nextCursor) {

  public ChampionshipInvitationListResponse {
    items = List.copyOf(items);
  }

  public static ChampionshipInvitationListResponse from(
      InvitationPage<ChampionshipInvitationSummary> page) {
    return new ChampionshipInvitationListResponse(
        page.items().stream().map(ChampionshipInvitationResponse::from).toList(),
        page.nextCursor());
  }
}
