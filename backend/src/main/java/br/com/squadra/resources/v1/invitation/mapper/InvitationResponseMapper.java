package br.com.squadra.resources.v1.invitation.mapper;

import br.com.squadra.application.invitation.query.model.ChampionshipInvitationSummary;
import br.com.squadra.application.invitation.query.model.InvitationPage;
import br.com.squadra.application.invitation.query.model.ReceivedInvitationSummary;
import br.com.squadra.domain.invitation.ChampionshipInvitation;
import br.com.squadra.resources.v1.invitation.response.ChampionshipInvitationListResponse;
import br.com.squadra.resources.v1.invitation.response.ChampionshipInvitationResponse;
import br.com.squadra.resources.v1.invitation.response.InvitationActionResponse;
import br.com.squadra.resources.v1.invitation.response.ReceivedInvitationListResponse;
import br.com.squadra.resources.v1.invitation.response.ReceivedInvitationResponse;

public final class InvitationResponseMapper {

  private InvitationResponseMapper() {}

  public static ChampionshipInvitationResponse championshipInvitation(
      ChampionshipInvitation invitation) {
    return new ChampionshipInvitationResponse(
        invitation.id(),
        invitation.championshipId(),
        invitation.recipientUserId(),
        invitation.status().name(),
        invitation.createdAt(),
        invitation.expiresAt());
  }

  public static ChampionshipInvitationResponse championshipInvitation(
      ChampionshipInvitationSummary summary) {
    return new ChampionshipInvitationResponse(
        summary.id(),
        summary.championshipId(),
        summary.recipientUserId(),
        summary.status().name(),
        summary.createdAt(),
        summary.expiresAt());
  }

  public static ChampionshipInvitationListResponse championshipInvitations(
      InvitationPage<ChampionshipInvitationSummary> page) {
    return new ChampionshipInvitationListResponse(
        page.items().stream().map(InvitationResponseMapper::championshipInvitation).toList(),
        page.nextCursor());
  }

  public static InvitationActionResponse invitationAction(ChampionshipInvitation invitation) {
    return new InvitationActionResponse(invitation.id(), invitation.status().name());
  }

  public static ReceivedInvitationResponse receivedInvitation(ReceivedInvitationSummary summary) {
    return new ReceivedInvitationResponse(
        summary.id(),
        summary.championshipId(),
        summary.championshipName(),
        summary.status().name(),
        summary.createdAt(),
        summary.expiresAt());
  }

  public static ReceivedInvitationListResponse receivedInvitations(
      InvitationPage<ReceivedInvitationSummary> page) {
    return new ReceivedInvitationListResponse(
        page.items().stream().map(InvitationResponseMapper::receivedInvitation).toList(),
        page.nextCursor());
  }
}
