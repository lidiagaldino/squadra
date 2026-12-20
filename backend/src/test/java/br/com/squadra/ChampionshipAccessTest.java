package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import br.com.squadra.domain.championship.ChampionshipAccess;
import br.com.squadra.domain.championship.EffectiveChampionshipPermission;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.domain.championship.MembershipRole;
import java.util.Set;
import org.junit.jupiter.api.Test;

class ChampionshipAccessTest {

  @Test
  void ownerHasEffectiveAccessWithoutExplicitGrants() {
    var access = new ChampionshipAccess(MembershipRole.OWNER, Set.of());

    assertTrue(access.canReadChampionship());
    assertTrue(access.canEditChampionship());
    assertEquals(
        java.util.List.of(
            EffectiveChampionshipPermission.READ_CHAMPIONSHIP,
            EffectiveChampionshipPermission.EDIT_CHAMPIONSHIP,
            EffectiveChampionshipPermission.MANAGE_CATEGORIES,
            EffectiveChampionshipPermission.MANAGE_TEAMS,
            EffectiveChampionshipPermission.MANAGE_ATHLETES),
        access.effectivePermissions());
  }

  @Test
  void collaboratorHasReadOnlyAccessByDefault() {
    var access = new ChampionshipAccess(MembershipRole.COLLABORATOR, Set.of());

    assertTrue(access.canReadChampionship());
    assertFalse(access.canEditChampionship());
    assertEquals(
        java.util.List.of(EffectiveChampionshipPermission.READ_CHAMPIONSHIP),
        access.effectivePermissions());
  }

  @Test
  void collaboratorCanEditOnlyWhenTheStoredGrantIsPresent() {
    var access =
        new ChampionshipAccess(
            MembershipRole.COLLABORATOR, Set.of(MembershipPermission.EDIT_CHAMPIONSHIP));

    assertTrue(access.canEditChampionship());
    assertEquals(2, access.effectivePermissions().size());
  }

  @Test
  void collaboratorCategoryAndTeamGrantsAreIndependent() {
    var categoryAccess =
        new ChampionshipAccess(
            MembershipRole.COLLABORATOR, Set.of(MembershipPermission.MANAGE_CATEGORIES));
    var teamAccess =
        new ChampionshipAccess(
            MembershipRole.COLLABORATOR, Set.of(MembershipPermission.MANAGE_TEAMS));

    assertTrue(categoryAccess.canManageCategories());
    assertFalse(categoryAccess.canManageTeams());
    assertFalse(categoryAccess.canEditChampionship());
    assertEquals(
        java.util.List.of(
            EffectiveChampionshipPermission.READ_CHAMPIONSHIP,
            EffectiveChampionshipPermission.MANAGE_CATEGORIES),
        categoryAccess.effectivePermissions());
    assertTrue(teamAccess.canManageTeams());
    assertFalse(teamAccess.canManageCategories());
  }

  @Test
  void collaboratorAthleteGrantIsIndependentFromTeamAndCategoryAdministration() {
    var access =
        new ChampionshipAccess(
            MembershipRole.COLLABORATOR, Set.of(MembershipPermission.MANAGE_ATHLETES));

    assertTrue(access.canManageAthletes());
    assertFalse(access.canManageTeams());
    assertFalse(access.canManageCategories());
    assertFalse(access.canEditChampionship());
    assertEquals(
        java.util.List.of(
            EffectiveChampionshipPermission.READ_CHAMPIONSHIP,
            EffectiveChampionshipPermission.MANAGE_ATHLETES),
        access.effectivePermissions());
  }

  @Test
  void rejectsExplicitGrantsForOwners() {
    assertThrows(
        IllegalArgumentException.class,
        () ->
            new ChampionshipAccess(
                MembershipRole.OWNER, Set.of(MembershipPermission.EDIT_CHAMPIONSHIP)));
  }
}
