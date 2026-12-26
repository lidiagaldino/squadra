package br.com.squadra.infra.persistence.invitation.mapper;

import br.com.squadra.domain.invitation.ChampionshipInvitation;
import br.com.squadra.domain.invitation.ChampionshipInvitationStatus;
import br.com.squadra.infra.persistence.invitation.entity.ChampionshipInvitationEntity;

public final class ChampionshipInvitationEntityMapper {

  private ChampionshipInvitationEntityMapper() {}

  public static ChampionshipInvitationEntity toEntity(ChampionshipInvitation invitation) {
    ChampionshipInvitationEntity entity = new ChampionshipInvitationEntity();
    entity.id = invitation.id();
    entity.championshipId = invitation.championshipId();
    entity.invitedByUserId = invitation.invitedByUserId();
    entity.recipientUserId = invitation.recipientUserId();
    entity.status = invitation.status().name();
    entity.createdAt = invitation.createdAt();
    entity.expiresAt = invitation.expiresAt();
    entity.acceptedAt = invitation.acceptedAt();
    entity.declinedAt = invitation.declinedAt();
    entity.revokedAt = invitation.revokedAt();
    entity.replacedAt = invitation.replacedAt();
    return entity;
  }

  public static ChampionshipInvitation toDomain(ChampionshipInvitationEntity entity) {
    return new ChampionshipInvitation(
        entity.id,
        entity.championshipId,
        entity.invitedByUserId,
        entity.recipientUserId,
        ChampionshipInvitationStatus.valueOf(entity.status),
        entity.createdAt,
        entity.expiresAt,
        entity.acceptedAt,
        entity.declinedAt,
        entity.revokedAt,
        entity.replacedAt);
  }
}
