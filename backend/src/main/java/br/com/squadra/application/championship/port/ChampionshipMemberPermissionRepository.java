package br.com.squadra.application.championship.port;

import br.com.squadra.domain.championship.MembershipPermission;
import io.smallrye.mutiny.Uni;
import java.util.Collection;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

public interface ChampionshipMemberPermissionRepository {

  Uni<Set<MembershipPermission>> findForMember(UUID championshipId, UUID userId);

  Uni<Map<UUID, Set<MembershipPermission>>> findForMembers(
      UUID championshipId, Collection<UUID> userIds);

  Uni<Void> replace(UUID championshipId, UUID userId, Set<MembershipPermission> permissions);
}
