package br.com.squadra.infra.persistence.athlete.mapper;

import br.com.squadra.domain.athlete.Athlete;
import br.com.squadra.infra.persistence.athlete.entity.AthleteEntity;

public final class AthleteEntityMapper {

  private AthleteEntityMapper() {}

  public static AthleteEntity toEntity(Athlete athlete) {
    AthleteEntity entity = new AthleteEntity();
    entity.id = athlete.id();
    entity.championshipId = athlete.championshipId();
    entity.fullName = athlete.fullName();
    entity.canonicalName = athlete.canonicalName();
    entity.createdAt = athlete.createdAt();
    entity.updatedAt = athlete.updatedAt();
    entity.publicRosterAuthorized = athlete.publicRosterAuthorized();
    entity.publicRosterAuthorizationChangedBy = athlete.publicRosterAuthorizationChangedBy();
    entity.publicRosterAuthorizationChangedAt = athlete.publicRosterAuthorizationChangedAt();
    entity.version = athlete.version();
    return entity;
  }

  public static Athlete toDomain(AthleteEntity entity) {
    return new Athlete(
        entity.id,
        entity.championshipId,
        entity.fullName,
        entity.canonicalName,
        entity.createdAt,
        entity.updatedAt,
        entity.version,
        entity.publicRosterAuthorized,
        entity.publicRosterAuthorizationChangedBy,
        entity.publicRosterAuthorizationChangedAt);
  }
}
