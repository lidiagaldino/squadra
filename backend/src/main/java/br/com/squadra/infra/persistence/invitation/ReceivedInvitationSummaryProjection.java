package br.com.squadra.infra.persistence.invitation;

import br.com.squadra.application.invitation.ReceivedInvitationSummary;
import br.com.squadra.domain.invitation.InvitationListStatus;
import java.time.Instant;
import java.util.UUID;

public record ReceivedInvitationSummaryProjection(
    UUID id,
    UUID championshipId,
    String championshipName,
    String status,
    Instant createdAt,
    Instant expiresAt) {

  public ReceivedInvitationSummary toSummary() {
    return new ReceivedInvitationSummary(
        id,
        championshipId,
        championshipName,
        InvitationListStatus.valueOf(status),
        createdAt,
        expiresAt);
  }
}
