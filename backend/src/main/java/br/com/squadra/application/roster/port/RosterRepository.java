package br.com.squadra.application.roster.port;

import br.com.squadra.application.roster.query.model.CurrentAthleteAssociation;
import br.com.squadra.application.roster.query.model.RosterCursor;
import br.com.squadra.application.roster.query.model.RosterListItem;
import br.com.squadra.domain.roster.TeamRosterMembership;
import io.smallrye.mutiny.Uni;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public interface RosterRepository {

  Uni<List<RosterListItem>> list(
      UUID championshipId,
      UUID categoryId,
      UUID teamId,
      int fetchLimit,
      Optional<RosterCursor> cursor,
      Optional<String> canonicalQuery);

  Uni<Optional<TeamRosterMembership>> findByScope(
      UUID championshipId, UUID categoryId, UUID teamId, UUID membershipId, boolean forUpdate);

  Uni<Optional<TeamRosterMembership>> findActiveByAthleteAndCategory(
      UUID championshipId, UUID athleteId, UUID categoryId);

  Uni<Void> insert(TeamRosterMembership membership);

  Uni<TeamRosterMembership> update(TeamRosterMembership membership, long expectedVersion);

  Uni<Map<UUID, List<CurrentAthleteAssociation>>> currentAssociationsByAthleteIds(
      UUID championshipId, List<UUID> athleteIds);
}
