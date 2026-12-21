package br.com.squadra.application.championship.member.query.model;

import br.com.squadra.domain.championship.ChampionshipAccess;
import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.domain.championship.EffectiveChampionshipPermission;
import br.com.squadra.domain.championship.MembershipPermission;
import java.util.List;
import java.util.Set;
import java.util.UUID;

public record ChampionshipMemberSummary(
    UUID userId,
    String role,
    Set<MembershipPermission> permissions,
    List<EffectiveChampionshipPermission> effectivePermissions,
    java.time.Instant createdAt,
    java.time.Instant updatedAt,
    long version) {

  public ChampionshipMemberSummary {
    permissions = Set.copyOf(permissions);
    effectivePermissions = List.copyOf(effectivePermissions);
  }

  public static ChampionshipMemberSummary from(
      ChampionshipMember member, Set<MembershipPermission> permissions) {
    var access = new ChampionshipAccess(member.role(), permissions);
    return new ChampionshipMemberSummary(
        member.userId(),
        member.role().name(),
        permissions,
        access.effectivePermissions(),
        member.createdAt(),
        member.updatedAt(),
        member.version());
  }
}
