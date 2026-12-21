package br.com.squadra.application.championship.port;

import br.com.squadra.application.championship.member.query.model.ChampionshipCursor;
import br.com.squadra.domain.championship.ChampionshipMember;
import io.smallrye.mutiny.Uni;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ChampionshipMemberRepository {
  Uni<Void> insert(ChampionshipMember member);

  Uni<Optional<ChampionshipMember>> findByChampionshipAndUser(UUID championshipId, UUID userId);

  Uni<Optional<ChampionshipMember>> findByChampionshipAndUserForUpdate(
      UUID championshipId, UUID userId);

  Uni<List<ChampionshipMember>> listByChampionship(
      UUID championshipId, int fetchLimit, Optional<ChampionshipCursor> cursor);

  /** Updates the membership timestamp and lets Hibernate advance its optimistic version. */
  Uni<ChampionshipMember> advanceVersion(UUID championshipId, UUID userId, Instant updatedAt);

  Uni<Void> remove(UUID championshipId, UUID userId);
}
