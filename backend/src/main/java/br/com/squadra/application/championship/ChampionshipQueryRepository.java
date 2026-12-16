package br.com.squadra.application.championship;

import io.smallrye.mutiny.Uni;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ChampionshipQueryRepository {

  Uni<List<ChampionshipListItem>> listByMember(
      UUID userId, int fetchLimit, Optional<ChampionshipCursor> cursor);

  Uni<Optional<ChampionshipDetails>> findDetailsByMember(UUID championshipId, UUID userId);
}
