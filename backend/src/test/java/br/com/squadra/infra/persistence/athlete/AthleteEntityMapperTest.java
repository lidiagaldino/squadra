package br.com.squadra.infra.persistence.athlete;

import static org.junit.jupiter.api.Assertions.assertEquals;

import br.com.squadra.domain.athlete.Athlete;
import br.com.squadra.infra.persistence.athlete.entity.AthleteEntity;
import br.com.squadra.infra.persistence.athlete.mapper.AthleteEntityMapper;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AthleteEntityMapperTest {

  @Test
  void roundTripsScopedIdentityDisplayNameTimestampsAndVersion() {
    var athleteId = UUID.randomUUID();
    var championshipId = UUID.randomUUID();
    var createdAt = Instant.parse("2026-12-18T12:00:00Z");
    var updatedAt = Instant.parse("2026-12-20T12:00:00Z");
    var athlete =
        new Athlete(athleteId, championshipId, "Ação Souza", "ação souza", createdAt, updatedAt, 4);

    AthleteEntity entity = AthleteEntityMapper.toEntity(athlete);
    assertEquals(athleteId, entity.id);
    assertEquals(championshipId, entity.championshipId);
    assertEquals("Ação Souza", entity.fullName);
    assertEquals("ação souza", entity.canonicalName);
    assertEquals(createdAt, entity.createdAt);
    assertEquals(updatedAt, entity.updatedAt);
    assertEquals(4, entity.version);
    assertEquals(athlete, AthleteEntityMapper.toDomain(entity));
  }

  @Test
  void roundTripsDisclosureAuthorizationAndLastActorMetadata() {
    var athleteId = UUID.randomUUID();
    var championshipId = UUID.randomUUID();
    var actorId = UUID.randomUUID();
    var createdAt = Instant.parse("2026-12-18T12:00:00Z");
    var changedAt = createdAt.plusSeconds(50);
    var athlete =
        new Athlete(
            athleteId,
            championshipId,
            "Ação Souza",
            "ação souza",
            createdAt,
            changedAt,
            5,
            true,
            actorId,
            changedAt);

    AthleteEntity entity = AthleteEntityMapper.toEntity(athlete);
    assertEquals(true, entity.publicRosterAuthorized);
    assertEquals(actorId, entity.publicRosterAuthorizationChangedBy);
    assertEquals(changedAt, entity.publicRosterAuthorizationChangedAt);
    assertEquals(athlete, AthleteEntityMapper.toDomain(entity));
  }
}
