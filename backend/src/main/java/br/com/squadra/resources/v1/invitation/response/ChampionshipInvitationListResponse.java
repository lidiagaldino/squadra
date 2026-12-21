package br.com.squadra.resources.v1.invitation.response;

import java.util.List;

public record ChampionshipInvitationListResponse(
    List<ChampionshipInvitationResponse> items, String nextCursor) {

  public ChampionshipInvitationListResponse {
    items = List.copyOf(items);
  }
}
