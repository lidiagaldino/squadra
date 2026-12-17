package br.com.squadra.application.invitation;

import br.com.squadra.domain.invitation.InvitationListStatus;
import java.time.Instant;
import java.util.UUID;

public record ChampionshipInvitationSummary(
    UUID id,
    UUID championshipId,
    String championshipName,
    UUID recipientUserId,
    InvitationListStatus status,
    Instant createdAt,
    Instant expiresAt) {}
