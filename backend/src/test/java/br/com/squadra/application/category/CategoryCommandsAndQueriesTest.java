package br.com.squadra.application.category;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import br.com.squadra.application.access.port.BusinessAuditEventRepository;
import br.com.squadra.application.category.command.CategoryCommands;
import br.com.squadra.application.category.port.CategoryRepository;
import br.com.squadra.application.category.query.CategoryQueries;
import br.com.squadra.application.category.query.model.CategoryCursor;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.MembershipVersionPrecondition;
import br.com.squadra.application.championship.port.ChampionshipMemberPermissionRepository;
import br.com.squadra.application.championship.port.ChampionshipMemberRepository;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.model.AuthenticatedIdentity;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.access.BusinessAuditEvent;
import br.com.squadra.domain.category.Category;
import br.com.squadra.domain.category.InvalidCategoryException;
import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.domain.championship.MembershipRole;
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

class CategoryCommandsAndQueriesTest {

  private static final Instant NOW = Instant.parse("2026-12-18T12:00:00Z");
  private final UUID championshipId = UUID.randomUUID();
  private final UUID ownerId = UUID.randomUUID();
  private final UUID collaboratorId = UUID.randomUUID();
  private final UUID categoryId = UUID.randomUUID();
  private final CurrentIdentityProvider identities = mock(CurrentIdentityProvider.class);
  private final UserRepository users = mock(UserRepository.class);
  private final ChampionshipMemberRepository members = mock(ChampionshipMemberRepository.class);
  private final ChampionshipMemberPermissionRepository permissions =
      mock(ChampionshipMemberPermissionRepository.class);
  private final CategoryRepository categories = mock(CategoryRepository.class);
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
  private final CategoryAccess access = new CategoryAccess(identities, users, members, permissions);
  private final CategoryCommands commands =
      new CategoryCommands(access, categories, audit, unitOfWork, Clock.fixed(NOW, ZoneOffset.UTC));
  private final CategoryQueries queries = new CategoryQueries(access, categories, unitOfWork);

  @BeforeEach
  void setUp() {
    when(identities.currentIdentity())
        .thenReturn(new AuthenticatedIdentity("https://issuer.test", "subject", null, null));
    when(users.findByIssuerAndSubject("https://issuer.test", "subject"))
        .thenReturn(Uni.createFrom().item(Optional.of(user(ownerId))));
    when(members.findByChampionshipAndUser(championshipId, ownerId))
        .thenReturn(Uni.createFrom().item(Optional.of(member(ownerId, MembershipRole.OWNER))));
    when(members.findByChampionshipAndUser(championshipId, collaboratorId))
        .thenReturn(
            Uni.createFrom()
                .item(Optional.of(member(collaboratorId, MembershipRole.COLLABORATOR))));
    when(permissions.findForMember(any(), any())).thenReturn(Uni.createFrom().item(Set.of()));
    when(categories.listByChampionship(any(), anyInt(), any(), any()))
        .thenReturn(Uni.createFrom().item(List.of()));
    when(categories.findByChampionshipAndId(any(), any()))
        .thenReturn(Uni.createFrom().item(Optional.of(category("Copa Azul", 0))));
    when(categories.findByChampionshipAndIdForUpdate(any(), any()))
        .thenReturn(Uni.createFrom().item(Optional.of(category("Copa Azul", 0))));
    when(categories.insert(any())).thenReturn(Uni.createFrom().voidItem());
    when(categories.update(any(), anyLong()))
        .thenAnswer(invocation -> {
          Category updated = invocation.getArgument(0, Category.class);
          return Uni.createFrom().item(updated);
        });
    when(categories.delete(any(), anyLong())).thenReturn(Uni.createFrom().voidItem());
    when(audit.append(any())).thenReturn(Uni.createFrom().voidItem());
  }

  @Test
  void listsPagesAndValidatesQueryAndPageSizeAfterReadAuthorization() {
    var first = category("AA", 0);
    var second = category("BB", 0);
    when(categories.listByChampionship(championshipId, 2, Optional.empty(), Optional.empty()))
        .thenReturn(Uni.createFrom().item(List.of(first, second)));

    var page = queries.list(championshipId, null, null, null).await().indefinitely();
    assertEquals(List.of(), page.items());

    when(categories.listByChampionship(championshipId, 2, Optional.empty(), Optional.of("cup")))
        .thenReturn(Uni.createFrom().item(List.of(first, second)));
    var searched = queries.list(championshipId, 1, null, "  CUP  ").await().indefinitely();
    assertEquals(List.of(first), searched.items());
    assertEquals(
        CategoryCursor.encode(championshipId, "cup", first.canonicalName(), first.id()),
        searched.nextCursor());

    assertThrows(
        CategoryFailure.class,
        () -> queries.list(championshipId, 0, null, null).await().indefinitely());
    assertThrows(
        CategoryFailure.class,
        () -> queries.list(championshipId, 101, null, null).await().indefinitely());
    assertThrows(
        CategoryFailure.class,
        () -> queries.list(championshipId, 20, "malformed", null).await().indefinitely());
    assertThrows(
        CategoryFailure.class,
        () -> queries.list(championshipId, 20, null, " ").await().indefinitely());
    assertThrows(
        CategoryFailure.class,
        () -> queries.list(championshipId, 20, null, "x".repeat(101)).await().indefinitely());
  }

  @Test
  void readsOnlyWithinMembershipScopeAndHandlesMissingLocalIdentity() {
    assertEquals(
        "Copa Azul", queries.get(championshipId, categoryId).await().indefinitely().name());
    when(categories.findByChampionshipAndId(championshipId, categoryId))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    assertThrows(
        CategoryFailure.class,
        () -> queries.get(championshipId, categoryId).await().indefinitely());

    when(users.findByIssuerAndSubject("https://issuer.test", "subject"))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    assertThrows(
        LocalIdentityNotProvisionedException.class,
        () -> queries.get(championshipId, categoryId).await().indefinitely());

    when(users.findByIssuerAndSubject("https://issuer.test", "subject"))
        .thenReturn(Uni.createFrom().item(Optional.of(user(ownerId))));
    when(members.findByChampionshipAndUser(championshipId, ownerId))
        .thenReturn(Uni.createFrom().item(Optional.empty()));
    assertThrows(
        ChampionshipNotFoundException.class,
        () -> queries.get(championshipId, categoryId).await().indefinitely());
  }

  @Test
  void createsWithOwnerOrExplicitGrantAndAuditsAtomically() {
    var created =
        commands.create(championshipId, "  Copa   São   Paulo ", " motivo ").await().indefinitely();
    assertEquals("Copa São Paulo", created.name());
    verify(categories).insert(created);
    verify(audit).append(any(BusinessAuditEvent.class));

    when(members.findByChampionshipAndUser(championshipId, ownerId))
        .thenReturn(
            Uni.createFrom().item(Optional.of(member(ownerId, MembershipRole.COLLABORATOR))));
    when(permissions.findForMember(championshipId, ownerId))
        .thenReturn(Uni.createFrom().item(Set.of(MembershipPermission.MANAGE_CATEGORIES)));
    when(identities.currentIdentity())
        .thenReturn(new AuthenticatedIdentity("https://issuer.test", "subject", null, null));
    assertEquals(
        "Nova", commands.create(championshipId, "Nova", "porque").await().indefinitely().name());

    when(permissions.findForMember(championshipId, ownerId))
        .thenReturn(Uni.createFrom().item(Set.of(MembershipPermission.MANAGE_TEAMS)));
    assertThrows(
        InsufficientChampionshipPermissionException.class,
        () -> commands.create(championshipId, "Outra", "porque").await().indefinitely());
    when(permissions.findForMember(championshipId, ownerId))
        .thenReturn(Uni.createFrom().item(Set.of(MembershipPermission.MANAGE_CATEGORIES)));
    assertThrows(
        InvalidCategoryException.class,
        () -> commands.create(championshipId, "x", "porque").await().indefinitely());
    assertThrows(
        CategoryFailure.class,
        () -> commands.create(championshipId, "Nome válido", " ").await().indefinitely());
    assertThrows(
        CategoryFailure.class,
        () ->
            commands.create(championshipId, "Nome válido", "x".repeat(501)).await().indefinitely());
    verify(categories, never()).insert(argThat(category -> category.name().equals("Outra")));
  }

  @Test
  void updatesEnforcePreconditionsAndAvoidAuditForNoOp() {
    var changed =
        commands
            .update(
                championshipId,
                categoryId,
                MembershipVersionPrecondition.present(0),
                true,
                "Copa Verde",
                "Motivo")
            .await()
            .indefinitely();
    assertEquals("Copa Verde", changed.name());
    verify(categories).update(changed, 0L);
    verify(audit).append(any(BusinessAuditEvent.class));

    when(categories.findByChampionshipAndIdForUpdate(championshipId, categoryId))
        .thenReturn(Uni.createFrom().item(Optional.of(category("Copa Azul", 3))));
    var unchanged =
        commands
            .update(
                championshipId,
                categoryId,
                MembershipVersionPrecondition.present(3),
                true,
                "Copa Azul",
                null)
            .await()
            .indefinitely();
    assertEquals(3, unchanged.version());
    verify(audit, org.mockito.Mockito.times(1)).append(any(BusinessAuditEvent.class));

    var omitted =
        commands
            .update(
                championshipId,
                categoryId,
                MembershipVersionPrecondition.present(3),
                false,
                null,
                null)
            .await()
            .indefinitely();
    assertEquals("Copa Azul", omitted.name());
    assertThrows(
        br.com.squadra.application.championship.MissingMembershipPreconditionException.class,
        () ->
            commands
                .update(
                    championshipId,
                    categoryId,
                    MembershipVersionPrecondition.missing(),
                    false,
                    null,
                    null)
                .await()
                .indefinitely());
    assertThrows(
        br.com.squadra.application.championship.InvalidMembershipPreconditionException.class,
        () ->
            commands
                .update(
                    championshipId,
                    categoryId,
                    MembershipVersionPrecondition.malformed(),
                    false,
                    null,
                    null)
                .await()
                .indefinitely());
    assertThrows(
        CategoryFailure.class,
        () ->
            commands
                .update(
                    championshipId,
                    categoryId,
                    MembershipVersionPrecondition.present(2),
                    false,
                    null,
                    null)
                .await()
                .indefinitely());
    assertThrows(
        InvalidCategoryException.class,
        () ->
            commands
                .update(
                    championshipId,
                    categoryId,
                    MembershipVersionPrecondition.present(3),
                    true,
                    "x",
                    "Motivo")
                .await()
                .indefinitely());
    assertThrows(
        CategoryFailure.class,
        () ->
            commands
                .update(
                    championshipId,
                    categoryId,
                    MembershipVersionPrecondition.present(3),
                    true,
                    "Copa Roxa",
                    " ")
                .await()
                .indefinitely());
  }

  @Test
  void deletionPersistsAuditBeforeDeleteAndPropagatesFailures() {
    commands
        .delete(championshipId, categoryId, MembershipVersionPrecondition.present(0), "Encerrada")
        .await()
        .indefinitely();
    verify(audit).append(any(BusinessAuditEvent.class));
    verify(categories).delete(any(Category.class), eq(0L));

    assertThrows(
        CategoryFailure.class,
        () ->
            commands
                .delete(
                    championshipId,
                    categoryId,
                    MembershipVersionPrecondition.present(1),
                    "Encerrada")
                .await()
                .indefinitely());
    assertThrows(
        CategoryFailure.class,
        () ->
            commands
                .delete(championshipId, categoryId, MembershipVersionPrecondition.present(0), " ")
                .await()
                .indefinitely());
    when(audit.append(any()))
        .thenReturn(Uni.createFrom().failure(new IllegalStateException("audit unavailable")));
    assertThrows(
        IllegalStateException.class,
        () ->
            commands
                .delete(
                    championshipId,
                    categoryId,
                    MembershipVersionPrecondition.present(0),
                    "Encerrada")
                .await()
                .indefinitely());
    verify(categories, org.mockito.Mockito.times(1)).delete(any(Category.class), eq(0L));
  }

  private User user(UUID id) {
    return new User(id, "https://issuer.test", "subject", null, null, NOW);
  }

  private ChampionshipMember member(UUID id, MembershipRole role) {
    return new ChampionshipMember(championshipId, id, role, NOW, NOW, 0);
  }

  private Category category(String name, long version) {
    return new Category(
        categoryId,
        championshipId,
        name,
        name.toLowerCase(java.util.Locale.ROOT),
        NOW,
        NOW,
        version);
  }
}
