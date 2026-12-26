package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.ChampionshipVersionConflictException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.command.UpdateChampionship;
import br.com.squadra.application.championship.command.model.ChampionshipPatch;
import br.com.squadra.application.championship.command.model.ChampionshipPatch.Field;
import br.com.squadra.application.championship.member.query.model.ChampionshipCursor;
import br.com.squadra.application.championship.port.ChampionshipQueryRepository;
import br.com.squadra.application.championship.port.ChampionshipRepository;
import br.com.squadra.application.championship.query.model.ChampionshipDetails;
import br.com.squadra.application.championship.query.model.ChampionshipListItem;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.model.AuthenticatedIdentity;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.championship.Championship;
import br.com.squadra.domain.championship.ChampionshipAccess;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.domain.user.User;
import io.smallrye.mutiny.Uni;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class UpdateChampionshipTest {

  private static final UUID ID = UUID.randomUUID();
  private static final AuthenticatedIdentity IDENTITY =
      new AuthenticatedIdentity("https://issuer.example/", "subject", null, null);
  private static final User USER =
      new User(UUID.randomUUID(), IDENTITY.issuer(), IDENTITY.subject(), null, null, Instant.EPOCH);
  private static final Championship CURRENT =
      new Championship(
          ID,
          "Before",
          "Description",
          LocalDate.of(2026, 4, 1),
          LocalDate.of(2026, 4, 2),
          "Local",
          "America/Sao_Paulo",
          br.com.squadra.domain.championship.ChampionshipStatus.DRAFT,
          false,
          Instant.EPOCH,
          Instant.EPOCH,
          3);

  @Test
  void appliesOnlySuppliedFieldsAndIncrementsTheReturnedVersion() {
    Fixture fixture = new Fixture(Optional.of(USER), Optional.of(details()));

    ChampionshipDetails updated =
        fixture
            .useCase()
            .execute(
                ID,
                3,
                patch(
                    Field.supplied("After"),
                    Field.omitted(),
                    Field.omitted(),
                    Field.omitted(),
                    Field.omitted(),
                    Field.omitted()))
            .await()
            .indefinitely();

    assertEquals("After", updated.championship().name());
    assertEquals("Description", updated.championship().description());
    assertEquals(CURRENT.startDate(), updated.championship().startDate());
    assertEquals("Local", updated.championship().location());
    assertEquals(4, updated.championship().version());
    assertEquals(3, fixture.repository.expectedVersion);
    assertEquals(1, fixture.unitOfWork.transactions.get());
  }

  @Test
  void clearsOptionalFieldsAndDatePairWhenExplicitlySetToNull() {
    Fixture fixture = new Fixture(Optional.of(USER), Optional.of(details()));
    ChampionshipPatch patch =
        patch(
            Field.omitted(),
            Field.supplied(null),
            Field.supplied(null),
            Field.supplied(null),
            Field.supplied(null),
            Field.omitted());

    Championship updated =
        fixture.useCase().execute(ID, 3, patch).await().indefinitely().championship();

    assertNull(updated.description());
    assertNull(updated.startDate());
    assertNull(updated.endDate());
    assertNull(updated.location());
  }

  @Test
  void validatesCompleteResultingStateBeforeCallingPersistence() {
    Fixture fixture = new Fixture(Optional.of(USER), Optional.of(details()));
    ChampionshipPatch partialDateClear =
        patch(
            Field.omitted(),
            Field.omitted(),
            Field.supplied(null),
            Field.omitted(),
            Field.omitted(),
            Field.omitted());
    ChampionshipPatch invalidZone =
        patch(
            Field.omitted(),
            Field.omitted(),
            Field.omitted(),
            Field.omitted(),
            Field.omitted(),
            Field.supplied("Invalid/Zone"));

    assertThrows(
        IllegalArgumentException.class,
        () -> fixture.useCase().execute(ID, 3, partialDateClear).await().indefinitely());
    assertThrows(
        IllegalArgumentException.class,
        () -> fixture.useCase().execute(ID, 3, invalidZone).await().indefinitely());
    assertEquals(0, fixture.repository.updates.get());
  }

  @Test
  void rejectsStaleVersionsAndSkipsNoOpUpdates() {
    Fixture stale = new Fixture(Optional.of(USER), Optional.of(details()));
    assertThrows(
        ChampionshipVersionConflictException.class,
        () -> stale.useCase().execute(ID, 2, patchAllOmitted()).await().indefinitely());
    assertEquals(0, stale.repository.updates.get());

    Fixture noOp = new Fixture(Optional.of(USER), Optional.of(details()));
    var details = noOp.useCase().execute(ID, 3, patchAllOmitted()).await().indefinitely();
    assertEquals(3, details.championship().version());
    assertEquals(0, noOp.repository.updates.get());
  }

  @Test
  void concealsMissingMembershipAndRequiresOwnerPermission() {
    Fixture inaccessible = new Fixture(Optional.of(USER), Optional.empty());
    assertThrows(
        ChampionshipNotFoundException.class,
        () -> inaccessible.useCase().execute(ID, 3, patchAllOmitted()).await().indefinitely());
  }

  @Test
  void rejectsCollaboratorWithoutEditGrantBeforeEvaluatingStaleVersion() {
    var collaborator =
        new ChampionshipDetails(
            CURRENT, new ChampionshipAccess(MembershipRole.COLLABORATOR, Set.of()));
    Fixture fixture = new Fixture(Optional.of(USER), Optional.of(collaborator));

    assertThrows(
        InsufficientChampionshipPermissionException.class,
        () -> fixture.useCase().execute(ID, -1, patchAllOmitted()).await().indefinitely());
    assertEquals(0, fixture.repository.updates.get());
  }

  @Test
  void allowsCollaboratorWithEditGrantAndPreservesEffectiveAccess() {
    var collaborator =
        new ChampionshipDetails(
            CURRENT,
            new ChampionshipAccess(
                MembershipRole.COLLABORATOR, Set.of(MembershipPermission.EDIT_CHAMPIONSHIP)));
    Fixture fixture = new Fixture(Optional.of(USER), Optional.of(collaborator));

    var result =
        fixture
            .useCase()
            .execute(
                ID,
                3,
                patch(
                    Field.supplied("Collaborator edit"),
                    Field.omitted(),
                    Field.omitted(),
                    Field.omitted(),
                    Field.omitted(),
                    Field.omitted()))
            .await()
            .indefinitely();

    assertEquals("Collaborator edit", result.championship().name());
    assertEquals(MembershipRole.COLLABORATOR, result.membershipRole());
    assertTrue(result.access().canEditChampionship());
    assertEquals(1, fixture.repository.updates.get());
  }

  @Test
  void requiresAProvisionedLocalIdentityAndRejectsMissingArguments() {
    Fixture missingUser = new Fixture(Optional.empty(), Optional.empty());
    assertThrows(
        LocalIdentityNotProvisionedException.class,
        () -> missingUser.useCase().execute(ID, 0, patchAllOmitted()).await().indefinitely());

    Fixture fixture = new Fixture(Optional.of(USER), Optional.empty());
    assertThrows(
        NullPointerException.class, () -> fixture.useCase().execute(null, 0, patchAllOmitted()));
    assertThrows(NullPointerException.class, () -> fixture.useCase().execute(ID, 0, null));
  }

  private static ChampionshipDetails details() {
    return new ChampionshipDetails(CURRENT, MembershipRole.OWNER);
  }

  private static ChampionshipPatch patch(
      Field<String> name,
      Field<String> description,
      Field<LocalDate> startDate,
      Field<LocalDate> endDate,
      Field<String> location,
      Field<String> timeZone) {
    return new ChampionshipPatch(name, description, startDate, endDate, location, timeZone);
  }

  private static ChampionshipPatch patchAllOmitted() {
    return patch(
        Field.omitted(),
        Field.omitted(),
        Field.omitted(),
        Field.omitted(),
        Field.omitted(),
        Field.omitted());
  }

  private static class Fixture {
    private final User user;
    private final QueryRepository query;
    private final UpdateRepository repository = new UpdateRepository();
    private final DirectUnitOfWork unitOfWork = new DirectUnitOfWork();

    private Fixture(Optional<User> user, Optional<ChampionshipDetails> details) {
      this.user = user.orElse(null);
      query = new QueryRepository(details);
    }

    private UpdateChampionship useCase() {
      UserRepository users =
          new UserRepository() {
            @Override
            public Uni<Optional<User>> findByIssuerAndSubject(String issuer, String subject) {
              assertEquals(IDENTITY.issuer(), issuer);
              assertEquals(IDENTITY.subject(), subject);
              return Uni.createFrom().item(Optional.ofNullable(user));
            }

            @Override
            public Uni<Optional<User>> findById(UUID id) {
              return Uni.createFrom()
                  .item(Optional.ofNullable(user).filter(value -> value.id().equals(id)));
            }

            @Override
            public Uni<Void> insert(User ignored) {
              throw new UnsupportedOperationException("updates do not insert identities");
            }
          };
      return new UpdateChampionship(() -> IDENTITY, users, query, repository, unitOfWork);
    }
  }

  private static class QueryRepository implements ChampionshipQueryRepository {
    private Optional<ChampionshipDetails> details;

    private QueryRepository(Optional<ChampionshipDetails> details) {
      this.details = details;
    }

    @Override
    public Uni<List<ChampionshipListItem>> listByMember(
        UUID userId, int fetchLimit, Optional<ChampionshipCursor> cursor) {
      throw new UnsupportedOperationException("update does not list championships");
    }

    @Override
    public Uni<Optional<ChampionshipDetails>> findDetailsByMember(
        UUID championshipId, UUID userId) {
      assertEquals(ID, championshipId);
      assertEquals(USER.id(), userId);
      return Uni.createFrom().item(details);
    }
  }

  private static class UpdateRepository implements ChampionshipRepository {
    private final AtomicInteger updates = new AtomicInteger();
    private long expectedVersion;

    @Override
    public Uni<Void> insert(Championship ignored) {
      throw new UnsupportedOperationException("updates do not insert championships");
    }

    @Override
    public Uni<Long> update(Championship updated, long version) {
      updates.incrementAndGet();
      expectedVersion = version;
      return Uni.createFrom().item(version + 1);
    }
  }

  private static class DirectUnitOfWork implements ReactiveUnitOfWork {
    private final AtomicInteger transactions = new AtomicInteger();

    @Override
    public <T> Uni<T> withSession(java.util.function.Supplier<Uni<T>> work) {
      throw new UnsupportedOperationException("update uses a transaction");
    }

    @Override
    public <T> Uni<T> withTransaction(java.util.function.Supplier<Uni<T>> work) {
      transactions.incrementAndGet();
      return work.get();
    }
  }
}
