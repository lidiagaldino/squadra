package br.com.squadra.resources.v1.invitation.response;

import java.time.Instant;
import java.util.UUID;

public record ReceivedInvitationResponse(
    UUID id,
    UUID championshipId,
    String championshipName,
    String status,
    Instant createdAt,
    Instant expiresAt) {}
