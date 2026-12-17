package br.com.squadra.infra.persistence.invitation;

import br.com.squadra.application.invitation.ChampionshipInvitationSummary;
import br.com.squadra.domain.invitation.InvitationListStatus;
import java.time.Instant;
import java.util.UUID;

public record ChampionshipInvitationSummaryProjection(
    UUID id,
    UUID championshipId,
    String championshipName,
    UUID recipientUserId,
    String status,
    Instant createdAt,
    Instant expiresAt) {

  public ChampionshipInvitationSummary toSummary() {
    return new ChampionshipInvitationSummary(
        id,
        championshipId,
        championshipName,
        recipientUserId,
        InvitationListStatus.valueOf(status),
        createdAt,
        expiresAt);
  }
}
