package br.com.squadra.resources.v1;

import br.com.squadra.application.invitation.InvitationPage;
import br.com.squadra.application.invitation.ReceivedInvitationSummary;
import java.util.List;

public record ReceivedInvitationListResponse(
    List<ReceivedInvitationResponse> items, String nextCursor) {

  public ReceivedInvitationListResponse {
    items = List.copyOf(items);
  }

  public static ReceivedInvitationListResponse from(
      InvitationPage<ReceivedInvitationSummary> page) {
    return new ReceivedInvitationListResponse(
        page.items().stream().map(ReceivedInvitationResponse::from).toList(), page.nextCursor());
  }
}
