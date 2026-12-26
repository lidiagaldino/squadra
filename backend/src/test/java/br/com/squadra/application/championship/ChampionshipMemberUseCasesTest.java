package br.com.squadra.application.championship;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import br.com.squadra.application.access.port.AccessAuditEventRepository;
import br.com.squadra.application.championship.member.access.ChampionshipMemberAccess;
import br.com.squadra.application.championship.member.command.ChampionshipMemberCommands;
import br.com.squadra.application.championship.member.query.ChampionshipMemberQueries;
import br.com.squadra.application.championship.member.query.model.ChampionshipCursor;
import br.com.squadra.application.championship.port.ChampionshipMemberPermissionRepository;
import br.com.squadra.application.championship.port.ChampionshipMemberRepository;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.model.AuthenticatedIdentity;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.access.AccessAuditEvent;
import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.domain.user.User;
import io.smallrye.mutiny.Uni;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ChampionshipMemberUseCasesTest {

  private static final Instant CREATED_AT = Instant.parse("2026-12-16T12:00:00Z");
  private static final Instant NOW = Instant.parse("2026-12-17T12:00:00Z");
  private final UUID championshipId = UUID.randomUUID();
  private final UUID ownerId = UUID.randomUUID();
  private final UUID collaboratorId = UUID.randomUUID();
  private final CurrentIdentityProvider identities = mock(CurrentIdentityProvider.class);
  private final UserRepository users = mock(UserRepository.class);
  private final ChampionshipMemberRepository members = mock(ChampionshipMemberRepository.class);
  private final ChampionshipMemberPermissionRepository permissions =
      mock(ChampionshipMemberPermissionRepository.class);
  private final AccessAuditEventRepository audit = mock(AccessAuditEventRepository.class);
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
  private final ChampionshipMemberAccess access =
      new ChampionshipMemberAccess(identities, users, members);
  private final ChampionshipMemberCommands commands =
      new ChampionshipMemberCommands(
          access, members, permissions, audit, unitOfWork, Clock.fixed(NOW, ZoneOffset.UTC));
  private final ChampionshipMemberQueries queries =
      new ChampionshipMemberQueries(access, members, permissions, unitOfWork);

  @BeforeEach
  void setUp() {
    when(identities.currentIdentity())
        .thenReturn(new AuthenticatedIdentity("https://issuer.test", "owner-subject", null, null));
    when(users.findByIssuerAndSubject("https://issuer.test", "owner-subject"))
        .thenReturn(Uni.createFrom().item(Optional.of(user(ownerId, "owner-subject"))));
    when(members.findByChampionshipAndUser(any(), any()))
        .thenAnswer(invocation -> {
          UUID userId = invocation.getArgument(1);
          if (ownerId.equals(userId)) {
            return Uni.createFrom().item(Optional.of(member(ownerId, MembershipRole.OWNER, 0)));
          }
          if (collaboratorId.equals(userId)) {
            return Uni.createFrom()
                .item(Optional.of(member(collaboratorId, MembershipRole.COLLABORATOR, 0)));
          }
          return Uni.createFrom().item(Optional.empty());
        });
    when(members.findByChampionshipAndUserForUpdate(championshipId, ownerId))
        .thenReturn(Uni.createFrom().item(Optional.of(member(ownerId, MembershipRole.OWNER, 0))));
    when(members.findByChampionshipAndUserForUpdate(championshipId, collaboratorId))
        .thenReturn(
            Uni.createFrom()
                .item(Optional.of(member(collaboratorId, MembershipRole.COLLABORATOR, 0))));
    when(permissions.findForMember(championshipId, collaboratorId))
        .thenReturn(Uni.createFrom().item(Set.of()));
    when(permissions.findForMember(any(), any())).thenReturn(Uni.createFrom().item(Set.of()));
    when(permissions.findForMembers(any(), any())).thenReturn(Uni.createFrom().item(Map.of()));
    when(permissions.replace(any(), any(), any())).thenReturn(Uni.createFrom().voidItem());
    when(members.advanceVersion(any(), any(), any()))
        .thenAnswer(invocation ->
            Uni.createFrom().item(member(collaboratorId, MembershipRole.COLLABORATOR, 1, NOW)));
    when(audit.append(any())).thenReturn(Uni.createFrom().voidItem());
    when(members.remove(any(), any())).thenReturn(Uni.createFrom().voidItem());
  }

  @Test
  void readsMembershipPagesAndOnlyAllowsOwnersToListOtherMembers() {
    var first = member(ownerId, MembershipRole.OWNER, 0);
    var second = member(collaboratorId, MembershipRole.COLLABORATOR, 0);
    when(members.listByChampionship(championshipId, 2, Optional.empty()))
        .thenReturn(Uni.createFrom().item(List.of(first, second)));
    when(permissions.findForMembers(championshipId, List.of(first.userId())))
        .thenReturn(Uni.createFrom().item(Map.of()));

    var page = queries.list(championshipId, 1, null).await().indefinitely();

    assertEquals(1, page.items().size());
    assertEquals(ownerId, page.items().getFirst().userId());
    assertEquals(ChampionshipCursor.encode(CREATED_AT, ownerId), page.nextCursor());
    assertEquals("OWNER", queries.me(championshipId).await().indefinitely().role());
    assertEquals(
        collaboratorId,
        queries.get(championshipId, collaboratorId).await().indefinitely().userId());

    assertThrows(
        InvalidChampionshipPageSizeException.class,
        () -> queries.list(championshipId, 101, null).await().indefinitely());
    assertThrows(
        InvalidChampionshipCursorException.class,
        () -> queries.list(championshipId, 20, "invalid").await().indefinitely());
    when(members.findByChampionshipAndUser(championshipId, ownerId))
        .thenReturn(
            Uni.createFrom().item(Optional.of(member(ownerId, MembershipRole.COLLABORATOR, 0))));
    assertThrows(
        InsufficientChampionshipPermissionException.class,
        () -> queries.list(championshipId, null, null).await().indefinitely());
  }

  @Test
  void grantsRevokesAndNoOpPermissionUpdatesMaintainVersionsAndAudits() {
    var granted =
        commands
            .updatePermissions(
                championshipId,
                collaboratorId,
                MembershipVersionPrecondition.present(0),
                Set.of(MembershipPermission.EDIT_CHAMPIONSHIP),
                "  Pode editar o campeonato  ")
            .await()
            .indefinitely();
    assertEquals(1, granted.version());
    verify(permissions)
        .replace(championshipId, collaboratorId, Set.of(MembershipPermission.EDIT_CHAMPIONSHIP));
    verify(audit).append(any(AccessAuditEvent.class));

    when(members.findByChampionshipAndUserForUpdate(championshipId, collaboratorId))
        .thenReturn(
            Uni.createFrom()
                .item(Optional.of(member(collaboratorId, MembershipRole.COLLABORATOR, 1))));
    when(permissions.findForMember(championshipId, collaboratorId))
        .thenReturn(Uni.createFrom().item(Set.of(MembershipPermission.EDIT_CHAMPIONSHIP)));
    when(members.advanceVersion(eq(championshipId), eq(collaboratorId), any()))
        .thenReturn(
            Uni.createFrom().item(member(collaboratorId, MembershipRole.COLLABORATOR, 2, NOW)));

    var unchanged =
        commands
            .updatePermissions(
                championshipId,
                collaboratorId,
                MembershipVersionPrecondition.present(1),
                Set.of(MembershipPermission.EDIT_CHAMPIONSHIP),
                null)
            .await()
            .indefinitely();
    assertEquals(1, unchanged.version());

    var revoked =
        commands
            .updatePermissions(
                championshipId,
                collaboratorId,
                MembershipVersionPrecondition.present(1),
                Set.of(),
                "x".repeat(500))
            .await()
            .indefinitely();
    assertEquals(2, revoked.version());
  }

  @Test
  void validatesActorTargetPreconditionPermissionsAndJustificationBeforeMutation() {
    assertThrows(
        InvalidMembershipChangeException.class,
        () ->
            commands
                .updatePermissions(
                    championshipId,
                    collaboratorId,
                    MembershipVersionPrecondition.present(0),
                    null,
                    "Reason")
                .await()
                .indefinitely());
    assertThrows(
        InvalidMembershipChangeException.class,
        () ->
            commands
                .updatePermissions(
                    championshipId,
                    collaboratorId,
                    MembershipVersionPrecondition.present(0),
                    Set.of(MembershipPermission.EDIT_CHAMPIONSHIP),
                    "x".repeat(501))
                .await()
                .indefinitely());
    assertThrows(
        InvalidMembershipChangeException.class,
        () ->
            commands
                .updatePermissions(
                    championshipId,
                    collaboratorId,
                    MembershipVersionPrecondition.present(0),
                    new HashSet<>(java.util.Collections.singletonList(null)),
                    "Reason")
                .await()
                .indefinitely());
    assertThrows(
        MissingMembershipPreconditionException.class,
        () ->
            commands
                .updatePermissions(
                    championshipId,
                    collaboratorId,
                    null,
                    Set.of(MembershipPermission.EDIT_CHAMPIONSHIP),
                    "Reason")
                .await()
                .indefinitely());
    assertThrows(
        MembershipVersionConflictException.class,
        () ->
            commands
                .updatePermissions(
                    championshipId,
                    collaboratorId,
                    MembershipVersionPrecondition.present(2),
                    Set.of(MembershipPermission.EDIT_CHAMPIONSHIP),
                    "Reason")
                .await()
                .indefinitely());
    assertThrows(
        OwnerMembershipImmutableException.class,
        () ->
            commands
                .updatePermissions(
                    championshipId,
                    ownerId,
                    MembershipVersionPrecondition.present(0),
                    Set.of(MembershipPermission.EDIT_CHAMPIONSHIP),
                    "Reason")
                .await()
                .indefinitely());
    assertThrows(
        InvalidMembershipChangeException.class,
        () ->
            commands
                .updatePermissions(
                    championshipId,
                    collaboratorId,
                    MembershipVersionPrecondition.present(0),
                    Set.of(MembershipPermission.EDIT_CHAMPIONSHIP),
                    "   ")
                .await()
                .indefinitely());
    verify(permissions, org.mockito.Mockito.never()).replace(any(), any(), any());
  }

  @Test
  void removalAuditsBeforeRemovingAndPropagatesAuditFailure() {
    commands
        .remove(
            championshipId,
            collaboratorId,
            MembershipVersionPrecondition.present(0),
            "Encerramento")
        .await()
        .indefinitely();
    verify(audit).append(any(AccessAuditEvent.class));
    verify(members).remove(championshipId, collaboratorId);

    when(audit.append(any()))
        .thenReturn(Uni.createFrom().failure(new IllegalStateException("audit unavailable")));
    assertThrows(
        IllegalStateException.class,
        () ->
            commands
                .remove(
                    championshipId,
                    collaboratorId,
                    MembershipVersionPrecondition.present(0),
                    "Encerramento")
                .await()
                .indefinitely());

    when(members.findByChampionshipAndUserForUpdate(championshipId, collaboratorId))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    assertThrows(
        MembershipNotFoundException.class,
        () ->
            commands
                .remove(
                    championshipId,
                    collaboratorId,
                    MembershipVersionPrecondition.present(0),
                    "Reason")
                .await()
                .indefinitely());
  }

  private User user(UUID id, String subject) {
    return new User(id, "https://issuer.test", subject, null, null, CREATED_AT);
  }

  private ChampionshipMember member(UUID userId, MembershipRole role, long version) {
    return member(userId, role, version, CREATED_AT);
  }

  private ChampionshipMember member(
      UUID userId, MembershipRole role, long version, Instant updatedAt) {
    return new ChampionshipMember(championshipId, userId, role, CREATED_AT, updatedAt, version);
  }
}
