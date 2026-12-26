package br.com.squadra.infra.persistence.team.mapper;

import br.com.squadra.domain.team.Team;
import br.com.squadra.infra.persistence.team.entity.TeamEntity;

public final class TeamEntityMapper {

  private TeamEntityMapper() {}

  public static TeamEntity toEntity(Team team) {
    TeamEntity entity = new TeamEntity();
    entity.id = team.id();
    entity.championshipId = team.championshipId();
    entity.categoryId = team.categoryId();
    entity.name = team.name();
    entity.canonicalName = team.canonicalName();
    entity.createdAt = team.createdAt();
    entity.updatedAt = team.updatedAt();
    entity.version = team.version();
    return entity;
  }

  public static Team toDomain(TeamEntity entity) {
    return new Team(
        entity.id,
        entity.championshipId,
        entity.categoryId,
        entity.name,
        entity.canonicalName,
        entity.createdAt,
        entity.updatedAt,
        entity.version);
  }
}
