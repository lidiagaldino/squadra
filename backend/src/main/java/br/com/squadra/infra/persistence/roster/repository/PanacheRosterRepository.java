package br.com.squadra.infra.persistence.roster.repository;

import br.com.squadra.application.roster.RosterFailure;
import br.com.squadra.application.roster.port.RosterRepository;
import br.com.squadra.application.roster.query.model.CurrentAthleteAssociation;
import br.com.squadra.application.roster.query.model.RosterCursor;
import br.com.squadra.application.roster.query.model.RosterListItem;
import br.com.squadra.domain.roster.TeamRosterMembership;
import br.com.squadra.infra.persistence.roster.entity.TeamRosterMembershipEntity;
import br.com.squadra.infra.persistence.roster.mapper.TeamRosterMembershipEntityMapper;
import io.quarkus.hibernate.reactive.panache.Panache;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.LockModeType;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class PanacheRosterRepository implements RosterRepository {

  private static final String ACTIVE_ATHLETE_CONSTRAINT = "uq_roster_active_athlete_category";
  private static final String ACTIVE_SHIRT_CONSTRAINT = "uq_roster_active_team_shirt_number";
  private static final String SHIRT_CHECK_CONSTRAINT = "ck_roster_memberships_shirt_number";

  private final TeamRosterMembershipEntityRepository entities;

  @Inject
  public PanacheRosterRepository(TeamRosterMembershipEntityRepository entities) {
    this.entities = entities;
  }

  @Override
  public Uni<List<RosterListItem>> list(
      UUID championshipId,
      UUID categoryId,
      UUID teamId,
      int fetchLimit,
      Optional<RosterCursor> cursor,
      Optional<String> canonicalQuery) {
    StringBuilder hql =
        new StringBuilder(
            "select r, a.fullName, a.canonicalName from TeamRosterMembershipEntity r "
                + "join AthleteEntity a on a.id = r.athleteId "
                + "and a.championshipId = r.championshipId "
                + "where r.championshipId = :championshipId and r.categoryId = :categoryId "
                + "and r.teamId = :teamId and r.removedAt is null");
    if (canonicalQuery.isPresent()) hql.append(" and locate(:canonicalQuery, a.canonicalName) > 0");
    if (cursor.isPresent()) {
      hql.append(
          " and (a.canonicalName > :cursorName or "
              + "(a.canonicalName = :cursorName and r.id > :cursorId))");
    }
    hql.append(" order by a.canonicalName asc, r.id asc");
    return Panache.getSession()
        .chain(session -> {
          var query =
              session
                  .createQuery(hql.toString(), Object[].class)
                  .setParameter("championshipId", championshipId)
                  .setParameter("categoryId", categoryId)
                  .setParameter("teamId", teamId)
                  .setMaxResults(fetchLimit);
          canonicalQuery.ifPresent(value -> query.setParameter("canonicalQuery", value));
          cursor.ifPresent(value -> {
            query.setParameter("cursorName", value.canonicalName());
            query.setParameter("cursorId", value.membershipId());
          });
          return query.getResultList();
        })
        .map(rows ->
            rows.stream()
                .map(row ->
                    new RosterListItem(
                        TeamRosterMembershipEntityMapper.toDomain(
                            (TeamRosterMembershipEntity) row[0]),
                        (String) row[1],
                        (String) row[2]))
                .toList());
  }

  @Override
  public Uni<Optional<TeamRosterMembership>> findByScope(
      UUID championshipId, UUID categoryId, UUID teamId, UUID membershipId, boolean forUpdate) {
    return Panache.getSession()
        .chain(session -> {
          var query =
              session
                  .createQuery(
                      "from TeamRosterMembershipEntity r where r.championshipId = :championshipId "
                          + "and r.categoryId = :categoryId and r.teamId = :teamId "
                          + "and r.id = :membershipId",
                      TeamRosterMembershipEntity.class)
                  .setParameter("championshipId", championshipId)
                  .setParameter("categoryId", categoryId)
                  .setParameter("teamId", teamId)
                  .setParameter("membershipId", membershipId);
          if (forUpdate) query.setLockMode(LockModeType.PESSIMISTIC_WRITE);
          return query.getSingleResultOrNull();
        })
        .map(entity -> Optional.ofNullable(entity).map(TeamRosterMembershipEntityMapper::toDomain));
  }

  @Override
  public Uni<Optional<TeamRosterMembership>> findActiveByAthleteAndCategory(
      UUID championshipId, UUID athleteId, UUID categoryId) {
    return Panache.getSession()
        .chain(session ->
            session
                .createQuery(
                    "from TeamRosterMembershipEntity r where r.championshipId = :championshipId "
                        + "and r.athleteId = :athleteId and r.categoryId = :categoryId "
                        + "and r.removedAt is null",
                    TeamRosterMembershipEntity.class)
                .setParameter("championshipId", championshipId)
                .setParameter("athleteId", athleteId)
                .setParameter("categoryId", categoryId)
                .getSingleResultOrNull())
        .map(entity -> Optional.ofNullable(entity).map(TeamRosterMembershipEntityMapper::toDomain));
  }

  @Override
  public Uni<Void> insert(TeamRosterMembership membership) {
    return entities
        .persistAndFlush(TeamRosterMembershipEntityMapper.toEntity(membership))
        .replaceWithVoid()
        .onFailure()
        .transform(this::mapConstraintFailure);
  }

  @Override
  public Uni<TeamRosterMembership> update(TeamRosterMembership membership, long expectedVersion) {
    return Panache.getSession()
        .chain(session ->
            session
                .find(
                    TeamRosterMembershipEntity.class,
                    membership.id(),
                    LockModeType.PESSIMISTIC_WRITE)
                .onItem()
                .ifNull()
                .failWith(() -> new RosterFailure(RosterFailure.Code.NOT_FOUND)))
        .flatMap(entity -> {
          if (!sameScope(entity, membership)) {
            return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.NOT_FOUND));
          }
          if (entity.version != expectedVersion) {
            return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.VERSION_STALE));
          }
          entity.shirtNumber = membership.shirtNumber();
          entity.removedAt = membership.removedAt();
          return entities
              .flush()
              .map(ignored -> TeamRosterMembershipEntityMapper.toDomain(entity))
              .onFailure()
              .transform(this::mapConstraintFailure);
        });
  }

  @Override
  public Uni<Map<UUID, List<CurrentAthleteAssociation>>> currentAssociationsByAthleteIds(
      UUID championshipId, List<UUID> athleteIds) {
    if (athleteIds.isEmpty()) return Uni.createFrom().item(Map.of());
    return Panache.getSession()
        .chain(session ->
            session
                .createQuery(
                    "select r.athleteId, r.categoryId, c.name, r.teamId, t.name, r.shirtNumber "
                        + "from TeamRosterMembershipEntity r "
                        + "join CategoryEntity c on c.id = r.categoryId "
                        + "and c.championshipId = r.championshipId "
                        + "join TeamEntity t on t.id = r.teamId "
                        + "and t.categoryId = r.categoryId "
                        + "and t.championshipId = r.championshipId "
                        + "where r.championshipId = :championshipId "
                        + "and r.athleteId in :athleteIds and r.removedAt is null "
                        + "order by c.canonicalName asc, c.id asc, t.canonicalName asc, t.id asc",
                    Object[].class)
                .setParameter("championshipId", championshipId)
                .setParameter("athleteIds", athleteIds)
                .getResultList())
        .map(rows -> {
          Map<UUID, List<CurrentAthleteAssociation>> result = new HashMap<>();
          for (Object[] row : rows) {
            result
                .computeIfAbsent((UUID) row[0], ignored -> new ArrayList<>())
                .add(
                    new CurrentAthleteAssociation(
                        (UUID) row[1],
                        (String) row[2],
                        (UUID) row[3],
                        (String) row[4],
                        (Integer) row[5]));
          }
          result.replaceAll((ignored, associations) -> List.copyOf(associations));
          return Map.copyOf(result);
        });
  }

  private Throwable mapConstraintFailure(Throwable failure) {
    String constraint = RosterConstraintViolation.constraintName(failure);
    if (ACTIVE_ATHLETE_CONSTRAINT.equals(constraint)) {
      return new RosterFailure(RosterFailure.Code.ATHLETE_ALREADY_ASSOCIATED_IN_CATEGORY);
    }
    if (ACTIVE_SHIRT_CONSTRAINT.equals(constraint)) {
      return new RosterFailure(RosterFailure.Code.SHIRT_NUMBER_ALREADY_ASSIGNED);
    }
    if (SHIRT_CHECK_CONSTRAINT.equals(constraint)) {
      return new RosterFailure(RosterFailure.Code.INVALID_SHIRT_NUMBER);
    }
    if ("23503".equals(RosterConstraintViolation.sqlState(failure))
        || "23001".equals(RosterConstraintViolation.sqlState(failure))) {
      return new RosterFailure(RosterFailure.Code.NOT_FOUND);
    }
    return failure;
  }

  private boolean sameScope(TeamRosterMembershipEntity entity, TeamRosterMembership membership) {
    return entity.championshipId.equals(membership.championshipId())
        && entity.categoryId.equals(membership.categoryId())
        && entity.teamId.equals(membership.teamId())
        && entity.athleteId.equals(membership.athleteId());
  }
}
