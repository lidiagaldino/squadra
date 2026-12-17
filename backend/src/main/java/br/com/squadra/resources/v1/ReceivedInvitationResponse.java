package br.com.squadra.resources.v1;

import br.com.squadra.application.invitation.ReceivedInvitationSummary;
import java.time.Instant;
import java.util.UUID;

public record ReceivedInvitationResponse(
    UUID id,
    UUID championshipId,
    String championshipName,
    String status,
    Instant createdAt,
    Instant expiresAt) {

  public static ReceivedInvitationResponse from(ReceivedInvitationSummary summary) {
    return new ReceivedInvitationResponse(
        summary.id(),
        summary.championshipId(),
        summary.championshipName(),
        summary.status().name(),
        summary.createdAt(),
        summary.expiresAt());
  }
}
