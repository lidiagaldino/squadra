package br.com.squadra.infra.persistence.championship;

import br.com.squadra.application.championship.ChampionshipMemberRepository;
import br.com.squadra.domain.championship.ChampionshipMember;
import io.quarkus.hibernate.reactive.panache.Panache;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.LockModeType;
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
}
