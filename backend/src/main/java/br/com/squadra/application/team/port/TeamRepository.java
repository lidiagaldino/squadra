package br.com.squadra.application.team.port;

import br.com.squadra.application.team.query.model.TeamCursor;
import br.com.squadra.domain.team.Team;
import io.smallrye.mutiny.Uni;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TeamRepository {

  Uni<List<Team>> list(
      UUID championshipId,
      Optional<UUID> categoryId,
      int fetchLimit,
      Optional<TeamCursor> cursor,
      Optional<String> canonicalQuery);

  Uni<Optional<Team>> findByChampionshipCategoryAndId(
      UUID championshipId, UUID categoryId, UUID teamId, boolean forUpdate);

  Uni<Void> insert(Team team);

  Uni<Team> update(Team team, long expectedVersion);

  Uni<Void> delete(Team team, long expectedVersion);
}
