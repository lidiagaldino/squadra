package br.com.squadra.resources.v1.invitation.request;

import java.util.UUID;

public record CreateChampionshipInvitationRequest(UUID recipientUserId) {}
