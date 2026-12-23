package br.com.squadra.application.team;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import br.com.squadra.application.access.BusinessAuditEventRepository;
import br.com.squadra.application.category.CategoryRepository;
import br.com.squadra.application.championship.ChampionshipMemberPermissionRepository;
import br.com.squadra.application.championship.ChampionshipMemberRepository;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.user.AuthenticatedIdentity;
import br.com.squadra.application.user.CurrentIdentityProvider;
import br.com.squadra.application.user.ReactiveUnitOfWork;
import br.com.squadra.application.user.UserRepository;
import br.com.squadra.domain.access.BusinessAuditEvent;
import br.com.squadra.domain.category.Category;
import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.domain.team.InvalidTeamException;
import br.com.squadra.domain.team.Team;
import br.com.squadra.domain.user.User;
import io.smallrye.mutiny.Uni;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ManageChampionshipTeamsTest {

  private static final Instant NOW = Instant.parse("2026-12-18T12:00:00Z");
  private final UUID championshipId = UUID.randomUUID();
  private final UUID ownerId = UUID.randomUUID();
  private final UUID collaboratorId = UUID.randomUUID();
  private final UUID categoryId = UUID.randomUUID();
  private final UUID teamId = UUID.randomUUID();
  private final CurrentIdentityProvider identities = mock(CurrentIdentityProvider.class);
  private final UserRepository users = mock(UserRepository.class);
  private final ChampionshipMemberRepository members = mock(ChampionshipMemberRepository.class);
  private final ChampionshipMemberPermissionRepository permissions =
      mock(ChampionshipMemberPermissionRepository.class);
  private final CategoryRepository categories = mock(CategoryRepository.class);
  private final TeamRepository teams = mock(TeamRepository.class);
  private final BusinessAuditEventRepository audit = mock(BusinessAuditEventRepository.class);
  private final ReactiveUnitOfWork unitOfWork =
      new ReactiveUnitOfWork() {
        @Override
        public <T> Uni<T> withSession(Supplier<Uni<T>> work) {
          return work.get();
        }

        @Override
        public <T> Uni<T> withTransaction(Supplier<Uni<T>> work) {
          return work.get();
        }
      };
  private final ManageChampionshipTeams useCase =
      new ManageChampionshipTeams(
          identities,
          users,
          members,
          permissions,
          categories,
          teams,
          audit,
          unitOfWork,
          Clock.fixed(NOW, ZoneOffset.UTC));

  @BeforeEach
  void setUp() {
    when(identities.currentIdentity())
        .thenReturn(new AuthenticatedIdentity("https://issuer.test", "owner-subject", null, null));
    identity(ownerId, "owner-subject");
    identity(collaboratorId, "collaborator-subject");
    when(members.findByChampionshipAndUser(championshipId, ownerId))
        .thenReturn(Uni.createFrom().item(Optional.of(member(ownerId, MembershipRole.OWNER))));
    when(members.findByChampionshipAndUser(championshipId, collaboratorId))
        .thenReturn(
            Uni.createFrom()
                .item(Optional.of(member(collaboratorId, MembershipRole.COLLABORATOR))));
    when(permissions.findForMember(any(), any())).thenReturn(Uni.createFrom().item(Set.of()));
    when(categories.findByChampionshipAndId(championshipId, categoryId))
        .thenReturn(Uni.createFrom().item(Optional.of(category())));
    when(categories.findByChampionshipAndIdForUpdate(championshipId, categoryId))
        .thenReturn(Uni.createFrom().item(Optional.of(category())));
    when(teams.findByChampionshipCategoryAndId(championshipId, categoryId, teamId, false))
        .thenReturn(Uni.createFrom().item(Optional.of(team("Aurora FC", 0))));
    when(teams.findByChampionshipCategoryAndId(championshipId, categoryId, teamId, true))
        .thenReturn(Uni.createFrom().item(Optional.of(team("Aurora FC", 0))));
    when(teams.list(any(), any(), anyInt(), any(), any()))
        .thenReturn(Uni.createFrom().item(List.of(team("Aurora FC", 0))));
    when(teams.insert(any())).thenReturn(Uni.createFrom().voidItem());
    when(teams.update(any(), anyLong()))
        .thenAnswer(invocation -> {
          Team changed = invocation.getArgument(0, Team.class);
          return Uni.createFrom()
              .item(
                  new Team(
                      changed.id(),
                      changed.championshipId(),
                      changed.categoryId(),
                      changed.name(),
                      changed.canonicalName(),
                      changed.createdAt(),
                      changed.updatedAt(),
                      changed.version() + 1));
        });
    when(teams.delete(any(), anyLong())).thenReturn(Uni.createFrom().voidItem());
    when(audit.append(any())).thenReturn(Uni.createFrom().voidItem());
  }

  @Test
  void listsAndReadsWithinMembershipScopeWithValidatedCursorAndFilters() {
    var page =
        useCase.list(championshipId, categoryId, 1, null, "  AURORA ").await().indefinitely();
    assertEquals(1, page.items().size());
    assertEquals(null, page.nextCursor());
    verify(categories).findByChampionshipAndId(championshipId, categoryId);
    verify(teams)
        .list(
            eq(championshipId),
            eq(Optional.of(categoryId)),
            eq(2),
            eq(Optional.empty()),
            eq(Optional.of("aurora")));
    assertEquals(
        "Aurora FC", useCase.get(championshipId, categoryId, teamId).await().indefinitely().name());
    when(teams.findByChampionshipCategoryAndId(championshipId, categoryId, teamId, false))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    assertThrows(
        TeamFailure.class,
        () -> useCase.get(championshipId, categoryId, teamId).await().indefinitely());

    when(teams.list(any(), any(), anyInt(), any(), any()))
        .thenReturn(Uni.createFrom().item(List.of(team("Alpha FC", 0), team("Beta FC", 0))));
    var paged = useCase.list(championshipId, null, 1, null, null).await().indefinitely();
    assertEquals(1, paged.items().size());
    assertEquals(
        "alpha fc",
        TeamCursor.decode(paged.nextCursor(), championshipId, null, null).canonicalName());
    assertEquals(
        1,
        useCase
            .list(championshipId, null, 1, paged.nextCursor(), null)
            .await()
            .indefinitely()
            .items()
            .size());
    assertThrows(
        TeamFailure.class,
        () -> useCase.list(championshipId, null, 20, "bad", null).await().indefinitely());
    assertThrows(
        TeamFailure.class,
        () -> useCase.list(championshipId, null, 20, null, " ").await().indefinitely());
    assertThrows(
        TeamFailure.class,
        () -> useCase.list(championshipId, null, 0, null, null).await().indefinitely());
    assertThrows(
        TeamFailure.class,
        () -> useCase.list(championshipId, null, 101, null, null).await().indefinitely());
    when(categories.findByChampionshipAndId(championshipId, categoryId))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    assertThrows(
        TeamFailure.class,
        () -> useCase.list(championshipId, categoryId, null, null, null).await().indefinitely());

    when(members.findByChampionshipAndUser(championshipId, collaboratorId))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    useCollaborator();
    assertThrows(
        ChampionshipNotFoundException.class,
        () -> useCase.get(championshipId, categoryId, teamId).await().indefinitely());
    when(users.findByIssuerAndSubject("https://issuer.test", "collaborator-subject"))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    assertThrows(
        LocalIdentityNotProvisionedException.class,
        () -> useCase.list(championshipId, null, null, null, null).await().indefinitely());
  }

  @Test
  void createsTeamsOnlyForOwnerOrManageTeamsAndAuditsTheEffectiveChange() {
    var created =
        useCase
            .create(championshipId, categoryId, "  Águias   FC ", " Cadastro inicial ")
            .await()
            .indefinitely();
    assertEquals("Águias FC", created.name());
    assertEquals(categoryId, created.categoryId());
    verify(categories).findByChampionshipAndIdForUpdate(championshipId, categoryId);
    verify(teams).insert(created);
    verify(audit).append(any(BusinessAuditEvent.class));

    useCollaborator();
    when(permissions.findForMember(championshipId, collaboratorId))
        .thenReturn(Uni.createFrom().item(Set.of(MembershipPermission.MANAGE_TEAMS)));
    assertEquals(
        "Nova equipe",
        useCase
            .create(championshipId, categoryId, "Nova equipe", "Motivo")
            .await()
            .indefinitely()
            .name());
    when(permissions.findForMember(championshipId, collaboratorId))
        .thenReturn(
            Uni.createFrom()
                .item(
                    Set.of(
                        MembershipPermission.MANAGE_CATEGORIES,
                        MembershipPermission.EDIT_CHAMPIONSHIP)));
    assertThrows(
        InsufficientChampionshipPermissionException.class,
        () ->
            useCase.create(championshipId, categoryId, "Negada", "Motivo").await().indefinitely());
    when(permissions.findForMember(championshipId, collaboratorId))
        .thenReturn(Uni.createFrom().item(Set.of(MembershipPermission.MANAGE_TEAMS)));
    assertThrows(
        InvalidTeamException.class,
        () -> useCase.create(championshipId, categoryId, "x", "Motivo").await().indefinitely());
    assertThrows(
        TeamFailure.class,
        () ->
            useCase.create(championshipId, categoryId, "Nome válido", " ").await().indefinitely());
    assertThrows(
        TeamFailure.class,
        () ->
            useCase.create(championshipId, categoryId, "Nome válido", null).await().indefinitely());
    assertThrows(
        TeamFailure.class,
        () ->
            useCase
                .create(championshipId, categoryId, "Nome válido", "x".repeat(501))
                .await()
                .indefinitely());
    when(categories.findByChampionshipAndIdForUpdate(championshipId, categoryId))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    assertThrows(
        TeamFailure.class,
        () ->
            useCase
                .create(championshipId, categoryId, "Nome válido", "Motivo")
                .await()
                .indefinitely());
  }

  @Test
  void updatesEnforceAuthorizationAndPreconditionsWithoutAuditingNoOps() {
    var updated =
        useCase
            .update(championshipId, categoryId, teamId, "\"0\"", true, "Aurora Feminina", "Motivo")
            .await()
            .indefinitely();
    assertEquals(1, updated.version());
    verify(teams).update(any(Team.class), eq(0L));
    verify(audit).append(any(BusinessAuditEvent.class));

    when(teams.findByChampionshipCategoryAndId(championshipId, categoryId, teamId, true))
        .thenReturn(Uni.createFrom().item(Optional.of(team("Aurora FC", 2))));
    var unchanged =
        useCase
            .update(championshipId, categoryId, teamId, "\"2\"", true, " Aurora   FC ", null)
            .await()
            .indefinitely();
    assertEquals(2, unchanged.version());
    var omitted =
        useCase
            .update(championshipId, categoryId, teamId, "\"2\"", false, null, null)
            .await()
            .indefinitely();
    assertEquals(2, omitted.version());
    verify(audit, org.mockito.Mockito.times(1)).append(any(BusinessAuditEvent.class));

    assertThrows(
        br.com.squadra.application.championship.MissingMembershipPreconditionException.class,
        () ->
            useCase
                .update(championshipId, categoryId, teamId, null, true, "Changed", "Reason")
                .await()
                .indefinitely());
    assertThrows(
        br.com.squadra.application.championship.InvalidMembershipPreconditionException.class,
        () ->
            useCase
                .update(championshipId, categoryId, teamId, "bad", true, "Changed", "Reason")
                .await()
                .indefinitely());
    assertThrows(
        TeamFailure.class,
        () ->
            useCase
                .update(championshipId, categoryId, teamId, "\"1\"", true, "Changed", "Reason")
                .await()
                .indefinitely());
    assertThrows(
        InvalidTeamException.class,
        () ->
            useCase
                .update(championshipId, categoryId, teamId, "\"2\"", true, "x", "Reason")
                .await()
                .indefinitely());
    assertThrows(
        TeamFailure.class,
        () ->
            useCase
                .update(championshipId, categoryId, teamId, "\"2\"", true, "Changed", " ")
                .await()
                .indefinitely());

    useCollaborator();
    when(permissions.findForMember(championshipId, collaboratorId))
        .thenReturn(Uni.createFrom().item(Set.of()));
    clearInvocations(teams);
    assertThrows(
        InsufficientChampionshipPermissionException.class,
        () ->
            useCase
                .update(
                    championshipId, categoryId, UUID.randomUUID(), "bad", true, "Changed", "Reason")
                .await()
                .indefinitely());
    verify(teams, never()).findByChampionshipCategoryAndId(any(), any(), any(), eq(true));
  }

  @Test
  void deletesWithAuditAndRollsBackWhenEitherPersistenceStepFails() {
    useCase
        .delete(championshipId, categoryId, teamId, "\"0\"", "Removal reason")
        .await()
        .indefinitely();
    verify(audit).append(any(BusinessAuditEvent.class));
    verify(teams).delete(any(Team.class), eq(0L));

    assertThrows(
        br.com.squadra.application.championship.MissingMembershipPreconditionException.class,
        () ->
            useCase
                .delete(championshipId, categoryId, teamId, null, "Reason")
                .await()
                .indefinitely());
    assertThrows(
        br.com.squadra.application.championship.InvalidMembershipPreconditionException.class,
        () ->
            useCase
                .delete(championshipId, categoryId, teamId, "bad", "Reason")
                .await()
                .indefinitely());
    assertThrows(
        TeamFailure.class,
        () ->
            useCase
                .delete(championshipId, categoryId, teamId, "\"1\"", "Reason")
                .await()
                .indefinitely());
    assertThrows(
        TeamFailure.class,
        () ->
            useCase
                .delete(championshipId, categoryId, teamId, "\"0\"", " ")
                .await()
                .indefinitely());
    when(audit.append(any()))
        .thenReturn(Uni.createFrom().failure(new IllegalStateException("audit failure")));
    assertThrows(
        IllegalStateException.class,
        () ->
            useCase
                .delete(championshipId, categoryId, teamId, "\"0\"", "Reason")
                .await()
                .indefinitely());
  }

  private void identity(UUID userId, String subject) {
    when(users.findByIssuerAndSubject("https://issuer.test", subject))
        .thenReturn(
            Uni.createFrom()
                .item(
                    Optional.of(
                        new User(userId, "https://issuer.test", subject, null, null, NOW))));
  }

  private void useCollaborator() {
    when(identities.currentIdentity())
        .thenReturn(
            new AuthenticatedIdentity("https://issuer.test", "collaborator-subject", null, null));
  }

  private Team team(String name, long version) {
    var team = Team.create(teamId, championshipId, categoryId, name, NOW);
    return new Team(
        team.id(),
        team.championshipId(),
        team.categoryId(),
        team.name(),
        team.canonicalName(),
        team.createdAt(),
        team.updatedAt(),
        version);
  }

  private Category category() {
    return new Category(categoryId, championshipId, "Open", "open", NOW, NOW, 0);
  }

  private ChampionshipMember member(UUID userId, MembershipRole role) {
    return new ChampionshipMember(championshipId, userId, role, NOW, NOW, 0);
  }
}
