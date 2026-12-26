package br.com.squadra.application.championship.port;

import br.com.squadra.application.championship.member.query.model.ChampionshipCursor;
import br.com.squadra.application.championship.query.model.ChampionshipDetails;
import br.com.squadra.application.championship.query.model.ChampionshipListItem;
import io.smallrye.mutiny.Uni;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ChampionshipQueryRepository {

  Uni<List<ChampionshipListItem>> listByMember(
      UUID userId, int fetchLimit, Optional<ChampionshipCursor> cursor);

  Uni<Optional<ChampionshipDetails>> findDetailsByMember(UUID championshipId, UUID userId);
}
