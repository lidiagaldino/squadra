package br.com.squadra.infra.persistence.championship.repository;

import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.ChampionshipVersionConflictException;
import br.com.squadra.application.championship.member.query.model.ChampionshipCursor;
import br.com.squadra.application.championship.port.ChampionshipQueryRepository;
import br.com.squadra.application.championship.port.ChampionshipRepository;
import br.com.squadra.application.championship.query.model.ChampionshipListItem;
import br.com.squadra.domain.championship.Championship;
import br.com.squadra.domain.championship.ChampionshipStatus;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.infra.persistence.championship.mapper.ChampionshipEntityMapper;
import br.com.squadra.infra.persistence.championship.projection.ChampionshipDetailsProjection;
import br.com.squadra.infra.persistence.championship.projection.ChampionshipListProjection;
import io.quarkus.hibernate.reactive.panache.Panache;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class PanacheChampionshipRepository
    implements ChampionshipRepository, ChampionshipQueryRepository {

  private final PanacheChampionshipEntityRepository entities;

  @Inject
  public PanacheChampionshipRepository(PanacheChampionshipEntityRepository entities) {
    this.entities = entities;
  }

  @Override
  public Uni<Void> insert(Championship championship) {
    return entities
        .persistAndFlush(ChampionshipEntityMapper.toEntity(championship))
        .replaceWithVoid();
  }

  @Override
  public Uni<Long> update(Championship championship, long expectedVersion) {
    return entities
        .findById(championship.id())
        .flatMap(entity -> {
          if (entity == null) {
            return Uni.createFrom().failure(new ChampionshipNotFoundException());
          }
          if (entity.version != expectedVersion) {
            return Uni.createFrom().failure(new ChampionshipVersionConflictException());
          }
          entity.name = championship.name();
          entity.description = championship.description();
          entity.startDate = championship.startDate();
          entity.endDate = championship.endDate();
          entity.location = championship.location();
          entity.timeZone = championship.timeZone();
          entity.updatedAt = championship.updatedAt();
          return entities.flush().map(ignored -> entity.version);
        });
  }

  @Override
  public Uni<List<ChampionshipListItem>> listByMember(
      UUID userId, int fetchLimit, Optional<ChampionshipCursor> cursor) {
    String query =
        "select new br.com.squadra.infra.persistence.championship.projection.ChampionshipListProjection("
            + "c.id, c.name, c.startDate, c.endDate, c.location, c.status, c.published, "
            + "m.role, c.createdAt) "
            + "from ChampionshipEntity c, ChampionshipMemberEntity m "
            + "where m.championshipId = c.id and m.userId = :userId";
    if (cursor.isPresent()) {
      query += " and (c.createdAt < :createdAt or (c.createdAt = :createdAt and c.id < :id))";
    }
    query += " order by c.createdAt desc, c.id desc";
    String hql = query;
    return Panache.getSession()
        .chain(session -> {
          var selection =
              session
                  .createQuery(hql, ChampionshipListProjection.class)
                  .setParameter("userId", userId)
                  .setMaxResults(fetchLimit);
          cursor.ifPresent(value -> {
            selection.setParameter("createdAt", value.createdAt());
            selection.setParameter("id", value.id());
          });
          return selection.getResultList();
        })
        .map(rows -> rows.stream().map(PanacheChampionshipRepository::toListItem).toList());
  }

  @Override
  public Uni<Optional<br.com.squadra.application.championship.query.model.ChampionshipDetails>>
      findDetailsByMember(UUID championshipId, UUID userId) {
    return Panache.getSession()
        .chain(session ->
            session
                .createQuery(
                    "select new br.com.squadra.infra.persistence.championship.projection."
                        + "ChampionshipDetailsProjection(c.id, c.name, c.description, c.startDate, "
                        + "c.endDate, c.location, c.timeZone, c.status, c.published, c.createdAt, "
                        + "c.updatedAt, c.version, m.role, p.permissionCode) "
                        + "from ChampionshipEntity c join ChampionshipMemberEntity m "
                        + "on m.championshipId = c.id "
                        + "left join ChampionshipMemberPermissionEntity p "
                        + "on p.championshipId = m.championshipId and p.userId = m.userId "
                        + "where c.id = :championshipId and m.userId = :userId",
                    ChampionshipDetailsProjection.class)
                .setParameter("championshipId", championshipId)
                .setParameter("userId", userId)
                .getSingleResultOrNull())
        .map(projection ->
            Optional.ofNullable(projection).map(ChampionshipDetailsProjection::toDetails));
  }

  private static ChampionshipListItem toListItem(ChampionshipListProjection row) {
    return new ChampionshipListItem(
        row.id(),
        row.name(),
        row.startDate(),
        row.endDate(),
        row.location(),
        ChampionshipStatus.valueOf(row.status()),
        row.published(),
        MembershipRole.valueOf(row.membershipRole()),
        row.createdAt());
  }
}
