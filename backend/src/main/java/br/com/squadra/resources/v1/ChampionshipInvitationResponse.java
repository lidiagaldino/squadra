package br.com.squadra.resources.v1;

import br.com.squadra.application.invitation.ChampionshipInvitationSummary;
import br.com.squadra.domain.invitation.ChampionshipInvitation;
import java.time.Instant;
import java.util.UUID;

public record ChampionshipInvitationResponse(
    UUID id,
    UUID championshipId,
    UUID recipientUserId,
    String status,
    Instant createdAt,
    Instant expiresAt) {

  public static ChampionshipInvitationResponse from(ChampionshipInvitation invitation) {
    return new ChampionshipInvitationResponse(
        invitation.id(),
        invitation.championshipId(),
        invitation.recipientUserId(),
        invitation.status().name(),
        invitation.createdAt(),
        invitation.expiresAt());
  }

  public static ChampionshipInvitationResponse from(ChampionshipInvitationSummary summary) {
    return new ChampionshipInvitationResponse(
        summary.id(),
        summary.championshipId(),
        summary.recipientUserId(),
        summary.status().name(),
        summary.createdAt(),
        summary.expiresAt());
  }
}
