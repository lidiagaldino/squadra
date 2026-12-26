package br.com.squadra.infra.persistence.championship.repository;

import br.com.squadra.application.championship.member.query.model.ChampionshipCursor;
import br.com.squadra.application.championship.port.ChampionshipMemberRepository;
import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.infra.persistence.championship.entity.ChampionshipMemberEntity;
import br.com.squadra.infra.persistence.championship.mapper.ChampionshipMemberEntityMapper;
import io.quarkus.hibernate.reactive.panache.Panache;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class PanacheChampionshipMemberRepository implements ChampionshipMemberRepository {

  private final PanacheChampionshipMemberEntityRepository entities;

  @Inject
  public PanacheChampionshipMemberRepository(PanacheChampionshipMemberEntityRepository entities) {
    this.entities = entities;
  }

  @Override
  public Uni<Void> insert(ChampionshipMember member) {
    return entities
        .persistAndFlush(ChampionshipMemberEntityMapper.toEntity(member))
        .replaceWithVoid();
  }

  @Override
  public Uni<Optional<ChampionshipMember>> findByChampionshipAndUser(
      UUID championshipId, UUID userId) {
    return find(championshipId, userId, false);
  }

  @Override
  public Uni<Optional<ChampionshipMember>> findByChampionshipAndUserForUpdate(
      UUID championshipId, UUID userId) {
    return find(championshipId, userId, true);
  }

  private Uni<Optional<ChampionshipMember>> find(UUID championshipId, UUID userId, boolean lock) {
    return Panache.getSession()
        .chain(session -> {
          var query =
              session
                  .createQuery(
                      "from ChampionshipMemberEntity m where m.championshipId = :championshipId "
                          + "and m.userId = :userId",
                      ChampionshipMemberEntity.class)
                  .setParameter("championshipId", championshipId)
                  .setParameter("userId", userId);
          if (lock) query.setLockMode(LockModeType.PESSIMISTIC_WRITE);
          return query.getSingleResultOrNull();
        })
        .map(entity -> Optional.ofNullable(entity).map(ChampionshipMemberEntityMapper::toDomain));
  }

  @Override
  public Uni<List<ChampionshipMember>> listByChampionship(
      UUID championshipId, int fetchLimit, Optional<ChampionshipCursor> cursor) {
    String hql = "from ChampionshipMemberEntity m where m.championshipId = :championshipId";
    if (cursor.isPresent()) {
      hql += " and (m.createdAt < :createdAt or (m.createdAt = :createdAt and m.userId < :userId))";
    }
    hql += " order by m.createdAt desc, m.userId desc";
    String queryText = hql;
    return Panache.getSession()
        .chain(session -> {
          var query =
              session
                  .createQuery(queryText, ChampionshipMemberEntity.class)
                  .setParameter("championshipId", championshipId)
                  .setMaxResults(fetchLimit);
          cursor.ifPresent(value -> {
            query.setParameter("createdAt", value.createdAt());
            query.setParameter("userId", value.id());
          });
          return query.getResultList();
        })
        .map(rows -> rows.stream().map(ChampionshipMemberEntityMapper::toDomain).toList());
  }

  @Override
  public Uni<ChampionshipMember> advanceVersion(
      UUID championshipId, UUID userId, Instant updatedAt) {
    var key = new ChampionshipMemberEntity.Key();
    key.championshipId = championshipId;
    key.userId = userId;
    return Panache.getSession()
        .chain(session ->
            session
                .find(ChampionshipMemberEntity.class, key, LockModeType.PESSIMISTIC_WRITE)
                .onItem()
                .ifNull()
                .failWith(IllegalStateException::new))
        .flatMap(entity -> {
          entity.updatedAt = updatedAt;
          return Panache.getSession()
              .chain(session -> session.flush())
              .map(ignored -> ChampionshipMemberEntityMapper.toDomain(entity));
        });
  }

  @Override
  public Uni<Void> remove(UUID championshipId, UUID userId) {
    var key = new ChampionshipMemberEntity.Key();
    key.championshipId = championshipId;
    key.userId = userId;
    return Panache.getSession()
        .chain(session -> session.find(ChampionshipMemberEntity.class, key))
        .flatMap(entity -> {
          if (entity == null) return Uni.createFrom().voidItem();
          return Panache.getSession()
              .chain(session -> session.remove(entity).chain(() -> session.flush()));
        });
  }
}
