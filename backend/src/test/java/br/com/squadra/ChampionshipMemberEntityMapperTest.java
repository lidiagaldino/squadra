package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;

import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.infra.persistence.championship.mapper.ChampionshipMemberEntityMapper;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ChampionshipMemberEntityMapperTest {

  @Test
  void mapsMembershipVersionAndTimestamps() {
    Instant createdAt = Instant.parse("2026-12-16T12:00:00Z");
    Instant updatedAt = createdAt.plusSeconds(30);
    var member =
        new ChampionshipMember(
            UUID.randomUUID(),
            UUID.randomUUID(),
            MembershipRole.COLLABORATOR,
            createdAt,
            updatedAt,
            2);

    var entity = ChampionshipMemberEntityMapper.toEntity(member);

    assertEquals(member.championshipId(), entity.championshipId);
    assertEquals(member.userId(), entity.userId);
    assertEquals("COLLABORATOR", entity.role);
    assertEquals(createdAt, entity.createdAt);
    assertEquals(updatedAt, entity.updatedAt);
    assertEquals(2, entity.version);
  }
}
