package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertThrows;

import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.domain.championship.MembershipRole;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ChampionshipMemberTest {

  private static final Instant NOW = Instant.parse("2026-12-16T12:00:00Z");

  @Test
  void rejectsNegativeVersionAndUpdatedTimeBeforeCreation() {
    assertThrows(
        IllegalArgumentException.class,
        () ->
            new ChampionshipMember(
                UUID.randomUUID(), UUID.randomUUID(), MembershipRole.OWNER, NOW, NOW, -1));
    assertThrows(
        IllegalArgumentException.class,
        () ->
            new ChampionshipMember(
                UUID.randomUUID(),
                UUID.randomUUID(),
                MembershipRole.COLLABORATOR,
                NOW,
                NOW.minusSeconds(1),
                0));
  }
}
