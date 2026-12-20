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

  public boolean canManageCategories() {
    return membershipRole == MembershipRole.OWNER
        || explicitPermissions.contains(MembershipPermission.MANAGE_CATEGORIES);
  }

  public boolean canManageTeams() {
    return membershipRole == MembershipRole.OWNER
        || explicitPermissions.contains(MembershipPermission.MANAGE_TEAMS);
  }

  public boolean canManageAthletes() {
    return membershipRole == MembershipRole.OWNER
        || explicitPermissions.contains(MembershipPermission.MANAGE_ATHLETES);
  }

  public List<EffectiveChampionshipPermission> effectivePermissions() {
    var effective = new java.util.ArrayList<EffectiveChampionshipPermission>();
    effective.add(EffectiveChampionshipPermission.READ_CHAMPIONSHIP);
    if (canEditChampionship()) effective.add(EffectiveChampionshipPermission.EDIT_CHAMPIONSHIP);
    if (canManageCategories()) effective.add(EffectiveChampionshipPermission.MANAGE_CATEGORIES);
    if (canManageTeams()) effective.add(EffectiveChampionshipPermission.MANAGE_TEAMS);
    if (canManageAthletes()) effective.add(EffectiveChampionshipPermission.MANAGE_ATHLETES);
    return List.copyOf(effective);
  }
}
