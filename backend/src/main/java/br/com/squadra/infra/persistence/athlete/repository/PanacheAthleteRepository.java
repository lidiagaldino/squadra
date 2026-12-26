package br.com.squadra.infra.persistence.athlete.repository;

import br.com.squadra.application.athlete.AthleteFailure;
import br.com.squadra.application.athlete.port.AthleteRepository;
import br.com.squadra.application.athlete.query.model.AthleteCursor;
import br.com.squadra.domain.athlete.Athlete;
import br.com.squadra.infra.persistence.athlete.entity.AthleteEntity;
import br.com.squadra.infra.persistence.athlete.mapper.AthleteEntityMapper;
import io.quarkus.hibernate.reactive.panache.Panache;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class PanacheAthleteRepository implements AthleteRepository {

  private final AthleteEntityRepository entities;

  @Inject
  public PanacheAthleteRepository(AthleteEntityRepository entities) {
    this.entities = entities;
  }

  @Override
  public Uni<List<Athlete>> list(
      UUID championshipId,
      int fetchLimit,
      Optional<AthleteCursor> cursor,
      Optional<String> canonicalQuery) {
    StringBuilder hql =
        new StringBuilder("from AthleteEntity a where a.championshipId = :championshipId");
    if (canonicalQuery.isPresent()) hql.append(" and locate(:canonicalQuery, a.canonicalName) > 0");
    if (cursor.isPresent()) {
      hql.append(
          " and (a.canonicalName > :cursorName or "
              + "(a.canonicalName = :cursorName and a.id > :cursorId))");
    }
    hql.append(" order by a.canonicalName asc, a.id asc");
    String query = hql.toString();
    return Panache.getSession()
        .chain(session -> {
          var selection =
              session
                  .createQuery(query, AthleteEntity.class)
                  .setParameter("championshipId", championshipId)
                  .setMaxResults(fetchLimit);
          canonicalQuery.ifPresent(value -> selection.setParameter("canonicalQuery", value));
          cursor.ifPresent(value -> {
            selection.setParameter("cursorName", value.canonicalName());
            selection.setParameter("cursorId", value.id());
          });
          return selection.getResultList();
        })
        .map(rows -> rows.stream().map(AthleteEntityMapper::toDomain).toList());
  }

  @Override
  public Uni<List<Athlete>> findEquivalentName(
      UUID championshipId, String canonicalName, Optional<UUID> excludedAthleteId) {
    String hql =
        "from AthleteEntity a where a.championshipId = :championshipId "
            + "and a.canonicalName = :canonicalName"
            + (excludedAthleteId.isPresent() ? " and a.id <> :excludedAthleteId" : "")
            + " order by a.id asc";
    return Panache.getSession()
        .chain(session -> {
          var query =
              session
                  .createQuery(hql, AthleteEntity.class)
                  .setParameter("championshipId", championshipId)
                  .setParameter("canonicalName", canonicalName);
          excludedAthleteId.ifPresent(id -> query.setParameter("excludedAthleteId", id));
          return query.getResultList();
        })
        .map(rows -> rows.stream().map(AthleteEntityMapper::toDomain).toList());
  }

  @Override
  public Uni<Void> lockCanonicalName(UUID championshipId, String canonicalName) {
    String lockKey = championshipId + ":" + canonicalName;
    return Panache.getSession()
        .chain(session ->
            session
                .createNativeQuery(
                    "WITH athlete_name_lock AS MATERIALIZED ("
                        + "SELECT pg_advisory_xact_lock(hashtextextended(:lockKey, 0))"
                        + ") SELECT 1 FROM athlete_name_lock",
                    Integer.class)
                .setParameter("lockKey", lockKey)
                .getSingleResult())
        .replaceWithVoid();
  }

  @Override
  public Uni<Optional<Athlete>> findByChampionshipAndId(
      UUID championshipId, UUID athleteId, boolean forUpdate) {
    return Panache.getSession()
        .chain(session -> {
          var query =
              session
                  .createQuery(
                      "from AthleteEntity a where a.championshipId = :championshipId "
                          + "and a.id = :athleteId",
                      AthleteEntity.class)
                  .setParameter("championshipId", championshipId)
                  .setParameter("athleteId", athleteId);
          if (forUpdate) query.setLockMode(LockModeType.PESSIMISTIC_WRITE);
          return query.getSingleResultOrNull();
        })
        .map(entity -> Optional.ofNullable(entity).map(AthleteEntityMapper::toDomain));
  }

  @Override
  public Uni<Void> insert(Athlete athlete) {
    return entities.persistAndFlush(AthleteEntityMapper.toEntity(athlete)).replaceWithVoid();
  }

  @Override
  public Uni<Athlete> update(Athlete athlete, long expectedVersion) {
    return Panache.getSession()
        .chain(session ->
            session
                .find(AthleteEntity.class, athlete.id(), LockModeType.PESSIMISTIC_WRITE)
                .onItem()
                .ifNull()
                .failWith(() -> new AthleteFailure(AthleteFailure.Code.NOT_FOUND)))
        .flatMap(entity -> {
          if (!entity.championshipId.equals(athlete.championshipId())) {
            return Uni.createFrom().failure(new AthleteFailure(AthleteFailure.Code.NOT_FOUND));
          }
          if (entity.version != expectedVersion) {
            return Uni.createFrom().failure(new AthleteFailure(AthleteFailure.Code.VERSION_STALE));
          }
          entity.fullName = athlete.fullName();
          entity.canonicalName = athlete.canonicalName();
          entity.updatedAt = athlete.updatedAt();
          entity.publicRosterAuthorized = athlete.publicRosterAuthorized();
          entity.publicRosterAuthorizationChangedBy = athlete.publicRosterAuthorizationChangedBy();
          entity.publicRosterAuthorizationChangedAt = athlete.publicRosterAuthorizationChangedAt();
          return entities.flush().map(ignored -> AthleteEntityMapper.toDomain(entity));
        });
  }

  @Override
  public Uni<Void> delete(Athlete athlete, long expectedVersion) {
    return Panache.getSession()
        .chain(session ->
            session
                .find(AthleteEntity.class, athlete.id(), LockModeType.PESSIMISTIC_WRITE)
                .onItem()
                .ifNull()
                .failWith(() -> new AthleteFailure(AthleteFailure.Code.NOT_FOUND)))
        .flatMap(entity -> {
          if (!entity.championshipId.equals(athlete.championshipId())) {
            return Uni.createFrom().failure(new AthleteFailure(AthleteFailure.Code.NOT_FOUND));
          }
          if (entity.version != expectedVersion) {
            return Uni.createFrom().failure(new AthleteFailure(AthleteFailure.Code.VERSION_STALE));
          }
          return Panache.getSession()
              .chain(session -> session.remove(entity).chain(session::flush))
              .onFailure()
              .transform(failure ->
                  AthleteConstraintViolation.isForeignKeyViolation(failure)
                      ? new AthleteFailure(AthleteFailure.Code.HAS_DEPENDENCIES)
                      : failure);
        });
  }
}
