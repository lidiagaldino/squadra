package br.com.squadra.application.invitation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.invitation.command.ChangeChampionshipInvitation;
import br.com.squadra.application.invitation.command.CreateChampionshipInvitation;
import br.com.squadra.application.invitation.port.ChampionshipInvitationRepository;
import br.com.squadra.application.invitation.query.ListChampionshipInvitations;
import br.com.squadra.application.invitation.query.ListMyInvitations;
import br.com.squadra.application.invitation.query.model.ChampionshipInvitationSummary;
import br.com.squadra.application.invitation.query.model.InvitationCursor;
import br.com.squadra.application.invitation.query.model.ReceivedInvitationSummary;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.model.AuthenticatedIdentity;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.access.AccessAuditAction;
import br.com.squadra.domain.access.AccessAuditEvent;
import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.domain.invitation.ChampionshipInvitation;
import br.com.squadra.domain.invitation.ChampionshipInvitationStatus;
import br.com.squadra.domain.invitation.InvitationListStatus;
import br.com.squadra.domain.user.User;
import io.smallrye.mutiny.Uni;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;

class InvitationUseCasesTest {

  private static final Instant NOW = Instant.parse("2026-12-17T15:00:00Z");

  @Test
  void createsAndReissuesInvitationsWithAtomicLifecycleAudits() {
    Fixture fixture = new Fixture();
    fixture.users.add(fixture.owner);
    fixture.users.add(fixture.recipient);
    fixture.members.add(fixture.ownerMembership());

    var first =
        fixture
            .create
            .execute(fixture.championshipId, fixture.recipient.id())
            .await()
            .indefinitely();
    var second =
        fixture
            .create
            .execute(fixture.championshipId, fixture.recipient.id())
            .await()
            .indefinitely();

    assertEquals(
        ChampionshipInvitationStatus.REPLACED, fixture.invitations.values.get(first.id()).status());
    assertEquals(ChampionshipInvitationStatus.PENDING, second.status());
    assertEquals(3, fixture.auditEvents.size());
    assertEquals(AccessAuditAction.INVITATION_REPLACED, fixture.auditEvents.get(1).action());
    assertEquals(AccessAuditAction.INVITATION_CREATED, fixture.auditEvents.get(2).action());
    assertEquals(fixture.owner.id(), fixture.auditEvents.get(2).actorUserId());
    assertEquals(fixture.championshipId, fixture.auditEvents.get(2).championshipId());
    assertEquals(second.id(), fixture.auditEvents.get(2).targetId());
    assertNotNull(second.expiresAt());
  }

  @Test
  void createRejectsMissingArgumentsIdentityChampionshipPermissionAndIneligibleRecipients() {
    Fixture fixture = new Fixture();
    assertFailure(
        IllegalArgumentException.class, fixture.create.execute(null, fixture.recipient.id()));
    assertFailure(
        IllegalArgumentException.class, fixture.create.execute(fixture.championshipId, null));
    assertFailure(
        LocalIdentityNotProvisionedException.class,
        fixture.create.execute(fixture.championshipId, fixture.recipient.id()));

    fixture.users.add(fixture.owner);
    assertFailure(
        ChampionshipNotFoundException.class,
        fixture.create.execute(fixture.championshipId, fixture.recipient.id()));

    fixture.members.add(fixture.member(fixture.owner.id(), MembershipRole.COLLABORATOR));
    assertFailure(
        InsufficientChampionshipPermissionException.class,
        fixture.create.execute(fixture.championshipId, fixture.recipient.id()));

    fixture.members.add(fixture.ownerMembership());
    assertFailure(
        InvitationRecipientNotInvitableException.class,
        fixture.create.execute(fixture.championshipId, fixture.owner.id()));
    assertFailure(
        InvitationRecipientNotInvitableException.class,
        fixture.create.execute(fixture.championshipId, UUID.randomUUID()));
    fixture.users.add(fixture.recipient);
    fixture.members.add(fixture.member(fixture.recipient.id(), MembershipRole.COLLABORATOR));
    assertFailure(
        InvitationRecipientNotInvitableException.class,
        fixture.create.execute(fixture.championshipId, fixture.recipient.id()));
    assertTrue(fixture.invitations.values.isEmpty());
    assertTrue(fixture.auditEvents.isEmpty());
  }

  @Test
  void recipientAcceptanceCreatesOneReadOnlyMembershipAndRepeatedTransitionsAreIdempotent() {
    Fixture fixture = new Fixture();
    fixture.users.add(fixture.recipient);
    fixture.invitations.insertNow(fixture.invitation());
    fixture.currentUser = fixture.recipient;

    var accepted = fixture.change.accept(fixture.invitationId).await().indefinitely();
    var repeated = fixture.change.accept(fixture.invitationId).await().indefinitely();

    assertEquals(ChampionshipInvitationStatus.ACCEPTED, accepted.status());
    assertEquals(accepted, repeated);
    assertEquals(1, fixture.members.values.size());
    assertEquals(
        MembershipRole.COLLABORATOR, fixture.members.values.values().iterator().next().role());
    assertEquals(1, fixture.auditEvents.size());
    assertEquals(AccessAuditAction.INVITATION_ACCEPTED, fixture.auditEvents.getFirst().action());
  }

  @Test
  void declineAndCancelReplayAreIdempotentAndAnIncompatibleTransitionConflicts() {
    Fixture fixture = new Fixture();
    fixture.users.add(fixture.recipient);
    fixture.invitations.insertNow(fixture.invitation());
    fixture.currentUser = fixture.recipient;
    fixture.change.decline(fixture.invitationId).await().indefinitely();
    fixture.change.decline(fixture.invitationId).await().indefinitely();
    assertEquals(1, fixture.auditEvents.size());
    assertFailure(InvitationConflictException.class, fixture.change.accept(fixture.invitationId));

    var secondInvitation = fixture.invitation(UUID.randomUUID());
    fixture.invitations.insertNow(secondInvitation);
    fixture.currentUser = fixture.owner;
    fixture.users.add(fixture.owner);
    fixture.members.add(fixture.ownerMembership());
    fixture.change.cancel(fixture.championshipId, secondInvitation.id()).await().indefinitely();
    fixture.change.cancel(fixture.championshipId, secondInvitation.id()).await().indefinitely();
    assertEquals(2, fixture.auditEvents.size());
    assertEquals(
        ChampionshipInvitationStatus.REVOKED,
        fixture.invitations.values.get(secondInvitation.id()).status());
  }

  @Test
  void changeConcealsForeignResourcesAndRejectsUnprovisionedOrUnauthorizedActors() {
    Fixture fixture = new Fixture();
    assertFailure(InvitationNotFoundException.class, fixture.change.accept(null));
    assertFailure(
        InvitationNotFoundException.class, fixture.change.cancel(fixture.championshipId, null));

    fixture.users.add(fixture.recipient);
    fixture.invitations.insertNow(fixture.invitation());
    fixture.currentUser = fixture.other;
    fixture.users.add(fixture.other);
    assertFailure(InvitationNotFoundException.class, fixture.change.accept(fixture.invitationId));

    fixture.currentUser = fixture.owner;
    assertFailure(
        LocalIdentityNotProvisionedException.class,
        fixture.change.cancel(fixture.championshipId, fixture.invitationId));
    fixture.users.add(fixture.owner);
    assertFailure(
        ChampionshipNotFoundException.class,
        fixture.change.cancel(fixture.championshipId, fixture.invitationId));
    fixture.members.add(fixture.member(fixture.owner.id(), MembershipRole.COLLABORATOR));
    assertFailure(
        InsufficientChampionshipPermissionException.class,
        fixture.change.cancel(fixture.championshipId, fixture.invitationId));
  }

  @Test
  void ownerAndRecipientListingValidateAuthorizationPaginationStatusAndCursors() {
    Fixture fixture = new Fixture();
    fixture.users.add(fixture.owner);
    fixture.users.add(fixture.recipient);
    fixture.members.add(fixture.ownerMembership());
    fixture.receivedRows =
        List.of(
            new ReceivedInvitationSummary(
                UUID.randomUUID(),
                fixture.championshipId,
                "Cup",
                InvitationListStatus.PENDING,
                NOW,
                NOW.plusSeconds(1)),
            new ReceivedInvitationSummary(
                UUID.randomUUID(),
                fixture.championshipId,
                "Cup",
                InvitationListStatus.REPLACED,
                NOW.minusSeconds(1),
                NOW));
    fixture.sentRows =
        List.of(
            new ChampionshipInvitationSummary(
                fixture.receivedRows.get(0).id(),
                fixture.championshipId,
                "Cup",
                fixture.recipient.id(),
                InvitationListStatus.PENDING,
                NOW,
                NOW.plusSeconds(1)),
            new ChampionshipInvitationSummary(
                fixture.receivedRows.get(1).id(),
                fixture.championshipId,
                "Cup",
                fixture.recipient.id(),
                InvitationListStatus.REPLACED,
                NOW.minusSeconds(1),
                NOW));

    var received = fixture.listMine.execute(1, null, "PENDING").await().indefinitely();
    var sent =
        fixture.listSent.execute(fixture.championshipId, 1, null, "EXPIRED").await().indefinitely();
    assertEquals(1, received.items().size());
    assertEquals(1, sent.items().size());
    assertNotNull(received.nextCursor());
    assertNotNull(sent.nextCursor());
    assertEquals(2, fixture.invitations.lastFetchLimit);
    assertEquals(Optional.of(InvitationListStatus.EXPIRED), fixture.invitations.lastStatus);

    assertFailure(
        InvalidInvitationPageSizeException.class, fixture.listMine.execute(0, null, null));
    assertFailure(
        InvalidInvitationPageSizeException.class,
        fixture.listSent.execute(fixture.championshipId, 101, null, null));
    assertFailure(
        InvalidInvitationCursorException.class, fixture.listMine.execute(null, "bad", null));
    String malformedTimestampCursor =
        "v1_"
            + java.util.Base64.getUrlEncoder()
                .withoutPadding()
                .encodeToString(
                    ("not-an-instant|" + UUID.randomUUID())
                        .getBytes(java.nio.charset.StandardCharsets.UTF_8));
    assertFailure(
        InvalidInvitationCursorException.class,
        fixture.listMine.execute(null, malformedTimestampCursor, null));
    assertFailure(
        InvalidInvitationStatusException.class, fixture.listMine.execute(null, null, "UNKNOWN"));
    assertFailure(
        InvalidInvitationCursorException.class,
        fixture.listSent.execute(fixture.championshipId, null, "bad", null));
    assertFailure(
        InvalidInvitationStatusException.class,
        fixture.listSent.execute(fixture.championshipId, null, null, "UNKNOWN"));
    assertFailure(IllegalArgumentException.class, fixture.listSent.execute(null, null, null, null));

    fixture.currentUser = fixture.other;
    assertFailure(
        LocalIdentityNotProvisionedException.class, fixture.listMine.execute(null, null, null));
    fixture.users.add(fixture.other);
    assertFailure(
        ChampionshipNotFoundException.class,
        fixture.listSent.execute(fixture.championshipId, null, null, null));
    fixture.members.add(fixture.member(fixture.other.id(), MembershipRole.COLLABORATOR));
    assertFailure(
        InsufficientChampionshipPermissionException.class,
        fixture.listSent.execute(fixture.championshipId, null, null, null));
  }

  private static <T extends Throwable> T assertFailure(Class<T> type, Uni<?> uni) {
    return assertThrows(type, () -> uni.await().indefinitely());
  }

  private static final class Fixture {
    private final UUID championshipId = UUID.randomUUID();
    private final UUID invitationId = UUID.randomUUID();
    private final AuthenticatedIdentity identity =
        new AuthenticatedIdentity("https://issuer.example", "owner-subject", null, null);
    private final User owner = user(UUID.randomUUID(), identity.subject());
    private final User recipient = user(UUID.randomUUID(), "recipient-subject");
    private final User other = user(UUID.randomUUID(), "other-subject");
    private User currentUser = owner;
    private final List<AccessAuditEvent> auditEvents = new ArrayList<>();
    private final InMemoryUsers users = new InMemoryUsers();
    private final InMemoryMembers members = new InMemoryMembers();
    private final InMemoryInvitations invitations = new InMemoryInvitations();
    private List<ChampionshipInvitationSummary> sentRows = List.of();
    private List<ReceivedInvitationSummary> receivedRows = List.of();
    private final CurrentIdentityProvider identityProvider = () -> currentIdentity();
    private final ReactiveUnitOfWork unitOfWork = new DirectUnitOfWork();
    private final Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
    private final CreateChampionshipInvitation create =
        new CreateChampionshipInvitation(
            identityProvider,
            users,
            members,
            invitations,
            event -> append(event),
            unitOfWork,
            clock);
    private final ChangeChampionshipInvitation change =
        new ChangeChampionshipInvitation(
            () -> currentIdentity(),
            users,
            members,
            invitations,
            event -> append(event),
            unitOfWork,
            clock);
    private final ListChampionshipInvitations listSent =
        new ListChampionshipInvitations(
            identityProvider, users, members, invitations, unitOfWork, clock);
    private final ListMyInvitations listMine =
        new ListMyInvitations(identityProvider, users, invitations, unitOfWork, clock);

    private AuthenticatedIdentity currentIdentity() {
      return new AuthenticatedIdentity("https://issuer.example", currentUser.subject(), null, null);
    }

    private Uni<Void> append(AccessAuditEvent event) {
      auditEvents.add(event);
      return Uni.createFrom().voidItem();
    }

    private ChampionshipMember ownerMembership() {
      return member(owner.id(), MembershipRole.OWNER);
    }

    private ChampionshipMember member(UUID userId, MembershipRole role) {
      return new ChampionshipMember(championshipId, userId, role, NOW, NOW, 0);
    }

    private ChampionshipInvitation invitation() {
      return invitation(invitationId);
    }

    private ChampionshipInvitation invitation(UUID id) {
      return ChampionshipInvitation.create(id, championshipId, owner.id(), recipient.id(), NOW);
    }

    private User user(UUID id, String subject) {
      return new User(id, "https://issuer.example", subject, null, null, NOW);
    }

    private final class InMemoryUsers implements UserRepository {
      private final Map<UUID, User> values = new HashMap<>();

      private void add(User user) {
        values.put(user.id(), user);
      }

      @Override
      public Uni<Optional<User>> findByIssuerAndSubject(String issuer, String subject) {
        return Uni.createFrom()
            .item(
                values.values().stream()
                    .filter(user -> user.issuer().equals(issuer) && user.subject().equals(subject))
                    .findFirst());
      }

      @Override
      public Uni<Optional<User>> findById(UUID id) {
        return Uni.createFrom().item(Optional.ofNullable(values.get(id)));
      }

      @Override
      public Uni<Void> insert(User user) {
        add(user);
        return Uni.createFrom().voidItem();
      }
    }

    private final class InMemoryMembers
        implements br.com.squadra.application.championship.port.ChampionshipMemberRepository {
      private final Map<String, ChampionshipMember> values = new HashMap<>();

      private void add(ChampionshipMember member) {
        values.put(key(member.championshipId(), member.userId()), member);
      }

      @Override
      public Uni<Void> insert(ChampionshipMember member) {
        if (values.containsKey(key(member.championshipId(), member.userId()))) {
          return Uni.createFrom().failure(new InvitationConflictException());
        }
        add(member);
        return Uni.createFrom().voidItem();
      }

      @Override
      public Uni<Optional<ChampionshipMember>> findByChampionshipAndUser(
          UUID championshipId, UUID userId) {
        return Uni.createFrom().item(Optional.ofNullable(values.get(key(championshipId, userId))));
      }

      @Override
      public Uni<Optional<ChampionshipMember>> findByChampionshipAndUserForUpdate(
          UUID championshipId, UUID userId) {
        return findByChampionshipAndUser(championshipId, userId);
      }

      @Override
      public Uni<List<ChampionshipMember>> listByChampionship(
          UUID championshipId,
          int fetchLimit,
          Optional<br.com.squadra.application.championship.member.query.model.ChampionshipCursor>
              cursor) {
        return Uni.createFrom().item(List.of());
      }

      @Override
      public Uni<ChampionshipMember> advanceVersion(
          UUID championshipId, UUID userId, java.time.Instant updatedAt) {
        var current = values.get(key(championshipId, userId));
        if (current == null) return Uni.createFrom().failure(new IllegalStateException());
        var updated =
            new ChampionshipMember(
                current.championshipId(),
                current.userId(),
                current.role(),
                current.createdAt(),
                updatedAt,
                current.version() + 1);
        add(updated);
        return Uni.createFrom().item(updated);
      }

      @Override
      public Uni<Void> remove(UUID championshipId, UUID userId) {
        values.remove(key(championshipId, userId));
        return Uni.createFrom().voidItem();
      }

      private String key(UUID championshipId, UUID userId) {
        return championshipId + ":" + userId;
      }
    }

    private final class InMemoryInvitations implements ChampionshipInvitationRepository {
      private final Map<UUID, ChampionshipInvitation> values = new HashMap<>();
      private Optional<InvitationListStatus> lastStatus = Optional.empty();
      private int lastFetchLimit;

      private void insertNow(ChampionshipInvitation invitation) {
        values.put(invitation.id(), invitation);
      }

      @Override
      public Uni<Void> insert(ChampionshipInvitation invitation) {
        insertNow(invitation);
        return Uni.createFrom().voidItem();
      }

      @Override
      public Uni<Optional<ChampionshipInvitation>> findPendingForUpdate(
          UUID championshipId, UUID recipientUserId) {
        return Uni.createFrom()
            .item(
                values.values().stream()
                    .filter(value -> value.championshipId().equals(championshipId))
                    .filter(value -> value.recipientUserId().equals(recipientUserId))
                    .filter(value -> value.status() == ChampionshipInvitationStatus.PENDING)
                    .findFirst());
      }

      @Override
      public Uni<Optional<ChampionshipInvitation>> findByRecipientForUpdate(
          UUID invitationId, UUID recipientUserId) {
        return Uni.createFrom()
            .item(
                Optional.ofNullable(values.get(invitationId))
                    .filter(value -> value.recipientUserId().equals(recipientUserId)));
      }

      @Override
      public Uni<Optional<ChampionshipInvitation>> findByChampionshipForUpdate(
          UUID championshipId, UUID invitationId) {
        return Uni.createFrom()
            .item(
                Optional.ofNullable(values.get(invitationId))
                    .filter(value -> value.championshipId().equals(championshipId)));
      }

      @Override
      public Uni<Void> update(ChampionshipInvitation invitation) {
        values.put(invitation.id(), invitation);
        return Uni.createFrom().voidItem();
      }

      @Override
      public Uni<List<ChampionshipInvitationSummary>> listForChampionship(
          UUID championshipId,
          Optional<InvitationListStatus> status,
          int fetchLimit,
          Optional<InvitationCursor> cursor,
          Instant now) {
        this.lastStatus = status;
        this.lastFetchLimit = fetchLimit;
        return Uni.createFrom().item(sentRows);
      }

      @Override
      public Uni<List<ReceivedInvitationSummary>> listForRecipient(
          UUID recipientUserId,
          Optional<InvitationListStatus> status,
          int fetchLimit,
          Optional<InvitationCursor> cursor,
          Instant now) {
        this.lastStatus = status;
        this.lastFetchLimit = fetchLimit;
        return Uni.createFrom().item(receivedRows);
      }
    }

    private static final class DirectUnitOfWork implements ReactiveUnitOfWork {
      @Override
      public <T> Uni<T> withSession(Supplier<Uni<T>> work) {
        return work.get();
      }

      @Override
      public <T> Uni<T> withTransaction(Supplier<Uni<T>> work) {
        return work.get();
      }
    }
  }
}
