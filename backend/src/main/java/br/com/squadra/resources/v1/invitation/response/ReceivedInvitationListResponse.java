package br.com.squadra.resources.v1.invitation.response;

import java.util.List;

public record ReceivedInvitationListResponse(
    List<ReceivedInvitationResponse> items, String nextCursor) {

  public ReceivedInvitationListResponse {
    items = List.copyOf(items);
  }
}
