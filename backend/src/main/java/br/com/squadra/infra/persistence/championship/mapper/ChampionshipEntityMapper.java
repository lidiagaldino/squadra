package br.com.squadra.infra.persistence.championship.mapper;

import br.com.squadra.domain.championship.Championship;
import br.com.squadra.domain.championship.ChampionshipStatus;
import br.com.squadra.infra.persistence.championship.entity.ChampionshipEntity;

public final class ChampionshipEntityMapper {

  private ChampionshipEntityMapper() {}

  public static ChampionshipEntity toEntity(Championship championship) {
    ChampionshipEntity entity = new ChampionshipEntity();
    entity.id = championship.id();
    entity.name = championship.name();
    entity.description = championship.description();
    entity.startDate = championship.startDate();
    entity.endDate = championship.endDate();
    entity.location = championship.location();
    entity.timeZone = championship.timeZone();
    entity.status = championship.status().name();
    entity.published = championship.published();
    entity.createdAt = championship.createdAt();
    entity.updatedAt = championship.updatedAt();
    entity.version = championship.version();
    return entity;
  }

  public static Championship toDomain(ChampionshipEntity entity) {
    return new Championship(
        entity.id,
        entity.name,
        entity.description,
        entity.startDate,
        entity.endDate,
        entity.location,
        entity.timeZone,
        ChampionshipStatus.valueOf(entity.status),
        entity.published,
        entity.createdAt,
        entity.updatedAt,
        entity.version);
  }
}
