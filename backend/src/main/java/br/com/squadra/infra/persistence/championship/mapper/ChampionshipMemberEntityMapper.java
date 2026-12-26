package br.com.squadra.infra.persistence.championship.mapper;

import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.infra.persistence.championship.entity.ChampionshipMemberEntity;

public final class ChampionshipMemberEntityMapper {

  private ChampionshipMemberEntityMapper() {}

  public static ChampionshipMemberEntity toEntity(ChampionshipMember member) {
    ChampionshipMemberEntity entity = new ChampionshipMemberEntity();
    entity.championshipId = member.championshipId();
    entity.userId = member.userId();
    entity.role = member.role().name();
    entity.createdAt = member.createdAt();
    entity.updatedAt = member.updatedAt();
    entity.version = member.version();
    return entity;
  }

  public static ChampionshipMember toDomain(ChampionshipMemberEntity entity) {
    return new ChampionshipMember(
        entity.championshipId,
        entity.userId,
        MembershipRole.valueOf(entity.role),
        entity.createdAt,
        entity.updatedAt,
        entity.version);
  }
}
