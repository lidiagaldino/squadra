package br.com.squadra.infra.persistence.roster.mapper;

import br.com.squadra.domain.roster.TeamRosterMembership;
import br.com.squadra.infra.persistence.roster.entity.TeamRosterMembershipEntity;

public final class TeamRosterMembershipEntityMapper {

  private TeamRosterMembershipEntityMapper() {}

  public static TeamRosterMembershipEntity toEntity(TeamRosterMembership membership) {
    TeamRosterMembershipEntity entity = new TeamRosterMembershipEntity();
    entity.id = membership.id();
    entity.championshipId = membership.championshipId();
    entity.categoryId = membership.categoryId();
    entity.teamId = membership.teamId();
    entity.athleteId = membership.athleteId();
    entity.shirtNumber = membership.shirtNumber();
    entity.associatedAt = membership.associatedAt();
    entity.removedAt = membership.removedAt();
    entity.version = membership.version();
    return entity;
  }

  public static TeamRosterMembership toDomain(TeamRosterMembershipEntity entity) {
    return new TeamRosterMembership(
        entity.id,
        entity.championshipId,
        entity.categoryId,
        entity.teamId,
        entity.athleteId,
        entity.shirtNumber,
        entity.associatedAt,
        entity.removedAt,
        entity.version);
  }
}
