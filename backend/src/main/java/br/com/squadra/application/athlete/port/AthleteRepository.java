package br.com.squadra.application.athlete.port;

import br.com.squadra.application.athlete.query.model.AthleteCursor;
import br.com.squadra.domain.athlete.Athlete;
import io.smallrye.mutiny.Uni;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AthleteRepository {

  Uni<List<Athlete>> list(
      UUID championshipId,
      int fetchLimit,
      Optional<AthleteCursor> cursor,
      Optional<String> canonicalQuery);

  Uni<List<Athlete>> findEquivalentName(
      UUID championshipId, String canonicalName, Optional<UUID> excludedAthleteId);

  Uni<Void> lockCanonicalName(UUID championshipId, String canonicalName);

  Uni<Optional<Athlete>> findByChampionshipAndId(
      UUID championshipId, UUID athleteId, boolean forUpdate);

  Uni<Void> insert(Athlete athlete);

  Uni<Athlete> update(Athlete athlete, long expectedVersion);

  Uni<Void> delete(Athlete athlete, long expectedVersion);
}
