package br.com.squadra.resources.v1;

import br.com.squadra.domain.invitation.ChampionshipInvitation;
import java.util.UUID;

public record InvitationActionResponse(UUID id, String status) {

  public static InvitationActionResponse from(ChampionshipInvitation invitation) {
    return new InvitationActionResponse(invitation.id(), invitation.status().name());
  }
}
