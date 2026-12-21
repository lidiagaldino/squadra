package br.com.squadra.infra.persistence.championship.repository;

import br.com.squadra.application.championship.port.ChampionshipMemberPermissionRepository;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.infra.persistence.championship.entity.ChampionshipMemberPermissionEntity;
import io.quarkus.hibernate.reactive.panache.Panache;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@ApplicationScoped
public class PanacheChampionshipMemberPermissionRepository
    implements ChampionshipMemberPermissionRepository {

  @Override
  public Uni<Set<MembershipPermission>> findForMember(UUID championshipId, UUID userId) {
    return findForMembers(championshipId, Set.of(userId))
        .map(results -> results.getOrDefault(userId, Set.of()));
  }

  @Override
  public Uni<Map<UUID, Set<MembershipPermission>>> findForMembers(
      UUID championshipId, Collection<UUID> userIds) {
    if (userIds.isEmpty()) return Uni.createFrom().item(Map.of());
    return Panache.getSession()
        .chain(session ->
            session
                .createQuery(
                    "from ChampionshipMemberPermissionEntity p where "
                        + "p.championshipId = :championshipId and p.userId in :userIds",
                    ChampionshipMemberPermissionEntity.class)
                .setParameter("championshipId", championshipId)
                .setParameter("userIds", userIds)
                .getResultList())
        .map(rows -> {
          Map<UUID, Set<MembershipPermission>> result = new HashMap<>();
          rows.forEach(row ->
              result
                  .computeIfAbsent(row.userId, ignored -> new java.util.HashSet<>())
                  .add(MembershipPermission.valueOf(row.permissionCode)));
          return result.entrySet().stream()
              .collect(
                  Collectors.toUnmodifiableMap(Map.Entry::getKey, e -> Set.copyOf(e.getValue())));
        });
  }

  @Override
  public Uni<Void> replace(
      UUID championshipId, UUID userId, Set<MembershipPermission> permissions) {
    return Panache.getSession()
        .chain(session ->
            session
                .createMutationQuery(
                    "delete from ChampionshipMemberPermissionEntity p where "
                        + "p.championshipId = :championshipId and p.userId = :userId")
                .setParameter("championshipId", championshipId)
                .setParameter("userId", userId)
                .executeUpdate())
        .chain(ignored -> {
          Uni<Void> inserts = Uni.createFrom().voidItem();
          for (MembershipPermission permission : permissions.stream().sorted().toList()) {
            var entity = new ChampionshipMemberPermissionEntity();
            entity.championshipId = championshipId;
            entity.userId = userId;
            entity.permissionCode = permission.name();
            inserts =
                inserts.chain(() -> Panache.getSession().chain(session -> session.persist(entity)));
          }
          return inserts.chain(() -> Panache.getSession().chain(session -> session.flush()));
        });
  }
}
