package br.com.squadra.application.championship;

import br.com.squadra.domain.championship.ChampionshipMember;
import io.smallrye.mutiny.Uni;
import java.util.Optional;
import java.util.UUID;

public interface ChampionshipMemberRepository {
  Uni<Void> insert(ChampionshipMember member);

  Uni<Optional<ChampionshipMember>> findByChampionshipAndUser(UUID championshipId, UUID userId);

  Uni<Optional<ChampionshipMember>> findByChampionshipAndUserForUpdate(
      UUID championshipId, UUID userId);
}
