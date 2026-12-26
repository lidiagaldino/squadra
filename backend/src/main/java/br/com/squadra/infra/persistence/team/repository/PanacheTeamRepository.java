package br.com.squadra.infra.persistence.team.repository;

import br.com.squadra.application.team.TeamFailure;
import br.com.squadra.application.team.port.TeamRepository;
import br.com.squadra.application.team.query.model.TeamCursor;
import br.com.squadra.domain.team.Team;
import br.com.squadra.infra.persistence.team.entity.TeamEntity;
import br.com.squadra.infra.persistence.team.mapper.TeamEntityMapper;
import io.quarkus.hibernate.reactive.panache.Panache;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class PanacheTeamRepository implements TeamRepository {

  private static final String UNIQUE_NAME_CONSTRAINT = "uq_teams_category_canonical_name";

  private final TeamEntityRepository entities;

  @Inject
  public PanacheTeamRepository(TeamEntityRepository entities) {
    this.entities = entities;
  }

  @Override
  public Uni<List<Team>> list(
      UUID championshipId,
      Optional<UUID> categoryId,
      int fetchLimit,
      Optional<TeamCursor> cursor,
      Optional<String> canonicalQuery) {
    StringBuilder hql =
        new StringBuilder("from TeamEntity t where t.championshipId = :championshipId");
    if (categoryId.isPresent()) hql.append(" and t.categoryId = :categoryId");
    if (canonicalQuery.isPresent()) hql.append(" and locate(:canonicalQuery, t.canonicalName) > 0");
    if (cursor.isPresent()) {
      hql.append(
          " and (t.canonicalName > :cursorName or "
              + "(t.canonicalName = :cursorName and t.id > :cursorId))");
    }
    hql.append(" order by t.canonicalName asc, t.id asc");
    return Panache.getSession()
        .chain(session -> {
          var query =
              session
                  .createQuery(hql.toString(), TeamEntity.class)
                  .setParameter("championshipId", championshipId)
                  .setMaxResults(fetchLimit);
          categoryId.ifPresent(value -> query.setParameter("categoryId", value));
          canonicalQuery.ifPresent(value -> query.setParameter("canonicalQuery", value));
          cursor.ifPresent(value -> {
            query.setParameter("cursorName", value.canonicalName());
            query.setParameter("cursorId", value.id());
          });
          return query.getResultList();
        })
        .map(rows -> rows.stream().map(TeamEntityMapper::toDomain).toList());
  }

  @Override
  public Uni<Optional<Team>> findByChampionshipCategoryAndId(
      UUID championshipId, UUID categoryId, UUID teamId, boolean forUpdate) {
    return Panache.getSession()
        .chain(session -> {
          var query =
              session
                  .createQuery(
                      "from TeamEntity t where t.championshipId = :championshipId "
                          + "and t.categoryId = :categoryId and t.id = :teamId",
                      TeamEntity.class)
                  .setParameter("championshipId", championshipId)
                  .setParameter("categoryId", categoryId)
                  .setParameter("teamId", teamId);
          if (forUpdate) query.setLockMode(LockModeType.PESSIMISTIC_WRITE);
          return query.getSingleResultOrNull();
        })
        .map(entity -> Optional.ofNullable(entity).map(TeamEntityMapper::toDomain));
  }

  @Override
  public Uni<Void> insert(Team team) {
    return entities
        .persistAndFlush(TeamEntityMapper.toEntity(team))
        .replaceWithVoid()
        .onFailure()
        .transform(failure -> mapConstraintFailure(failure, false));
  }

  @Override
  public Uni<Team> update(Team team, long expectedVersion) {
    return Panache.getSession()
        .chain(session ->
            session
                .find(TeamEntity.class, team.id(), LockModeType.PESSIMISTIC_WRITE)
                .onItem()
                .ifNull()
                .failWith(() -> new TeamFailure(TeamFailure.Code.NOT_FOUND)))
        .flatMap(entity -> {
          if (!entity.championshipId.equals(team.championshipId())
              || !entity.categoryId.equals(team.categoryId())) {
            return Uni.createFrom().failure(new TeamFailure(TeamFailure.Code.NOT_FOUND));
          }
          if (entity.version != expectedVersion) {
            return Uni.createFrom().failure(new TeamFailure(TeamFailure.Code.VERSION_STALE));
          }
          entity.name = team.name();
          entity.canonicalName = team.canonicalName();
          entity.updatedAt = team.updatedAt();
          return entities
              .flush()
              .map(ignored -> TeamEntityMapper.toDomain(entity))
              .onFailure()
              .transform(failure -> mapConstraintFailure(failure, false));
        });
  }

  @Override
  public Uni<Void> delete(Team team, long expectedVersion) {
    return Panache.getSession()
        .chain(session ->
            session
                .find(TeamEntity.class, team.id(), LockModeType.PESSIMISTIC_WRITE)
                .onItem()
                .ifNull()
                .failWith(() -> new TeamFailure(TeamFailure.Code.NOT_FOUND)))
        .flatMap(entity -> {
          if (!entity.championshipId.equals(team.championshipId())
              || !entity.categoryId.equals(team.categoryId())) {
            return Uni.createFrom().failure(new TeamFailure(TeamFailure.Code.NOT_FOUND));
          }
          if (entity.version != expectedVersion) {
            return Uni.createFrom().failure(new TeamFailure(TeamFailure.Code.VERSION_STALE));
          }
          return Panache.getSession()
              .chain(session -> session.remove(entity).chain(session::flush))
              .onFailure()
              .transform(failure -> mapConstraintFailure(failure, true));
        });
  }

  private Throwable mapConstraintFailure(Throwable failure, boolean deleting) {
    if (UNIQUE_NAME_CONSTRAINT.equals(TeamConstraintViolation.constraintName(failure))) {
      return new TeamFailure(TeamFailure.Code.NAME_ALREADY_EXISTS);
    }
    if (TeamConstraintViolation.isForeignKeyViolation(failure)) {
      return new TeamFailure(
          deleting ? TeamFailure.Code.HAS_DEPENDENCIES : TeamFailure.Code.CATEGORY_NOT_FOUND);
    }
    return failure;
  }
}
