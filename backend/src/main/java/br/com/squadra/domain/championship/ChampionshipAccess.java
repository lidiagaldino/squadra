package br.com.squadra.domain.championship;

import java.util.List;
import java.util.Objects;
import java.util.Set;

public record ChampionshipAccess(
    MembershipRole membershipRole, Set<MembershipPermission> explicitPermissions) {

  public ChampionshipAccess {
    Objects.requireNonNull(membershipRole, "membershipRole is required");
    Objects.requireNonNull(explicitPermissions, "explicitPermissions are required");
    explicitPermissions = Set.copyOf(explicitPermissions);
    if (membershipRole == MembershipRole.OWNER && !explicitPermissions.isEmpty()) {
      throw new IllegalArgumentException("Owner access must not contain explicit grants");
    }
  }

  public boolean canReadChampionship() {
    return true;
  }

  public boolean canEditChampionship() {
    return membershipRole == MembershipRole.OWNER
        || explicitPermissions.contains(MembershipPermission.EDIT_CHAMPIONSHIP);
  }

  public List<EffectiveChampionshipPermission> effectivePermissions() {
    return canEditChampionship()
        ? List.of(
            EffectiveChampionshipPermission.READ_CHAMPIONSHIP,
            EffectiveChampionshipPermission.EDIT_CHAMPIONSHIP)
        : List.of(EffectiveChampionshipPermission.READ_CHAMPIONSHIP);
  }
}
