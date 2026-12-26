package br.com.squadra.resources.v1.invitation.response;

import java.time.Instant;
import java.util.UUID;

public record ChampionshipInvitationResponse(
    UUID id,
    UUID championshipId,
    UUID recipientUserId,
    String status,
    Instant createdAt,
    Instant expiresAt) {}
