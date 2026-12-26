package br.com.squadra.application.invitation.query.model;

import br.com.squadra.domain.invitation.InvitationListStatus;
import java.time.Instant;
import java.util.UUID;

public record ReceivedInvitationSummary(
    UUID id,
    UUID championshipId,
    String championshipName,
    InvitationListStatus status,
    Instant createdAt,
    Instant expiresAt) {}
