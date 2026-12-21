package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import br.com.squadra.application.championship.InvalidChampionshipCursorException;
import br.com.squadra.application.championship.InvalidChampionshipPageSizeException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.member.query.model.ChampionshipCursor;
import br.com.squadra.application.championship.port.ChampionshipQueryRepository;
import br.com.squadra.application.championship.query.ListChampionships;
import br.com.squadra.application.championship.query.model.ChampionshipDetails;
import br.com.squadra.application.championship.query.model.ChampionshipListItem;
import br.com.squadra.application.championship.query.model.ChampionshipPage;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.model.AuthenticatedIdentity;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.championship.ChampionshipStatus;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.domain.user.User;
import io.smallrye.mutiny.Uni;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class ListChampionshipsTest {

  private static final AuthenticatedIdentity IDENTITY =
      new AuthenticatedIdentity("https://issuer.example/", "organizer", null, null);
  private static final User USER =
      new User(
          UUID.fromString("01000000-0000-0000-0000-000000000001"),
          IDENTITY.issuer(),
          IDENTITY.subject(),
          null,
          null,
          Instant.EPOCH);

  @Test
  void usesTheAuthenticatedLocalIdentityAndFetchesOneExtraItemForTheNextCursor() {
    CapturingQueryRepository repository = new CapturingQueryRepository(items(21));
    AtomicInteger sessionCount = new AtomicInteger();
    ListChampionships useCase = useCase(Optional.of(USER), repository, sessionCount);

    ChampionshipPage page = useCase.execute(null, null).await().indefinitely();

    assertEquals(1, sessionCount.get());
    assertEquals(USER.id(), repository.userId);
    assertEquals(21, repository.fetchLimit);
    assertEquals(20, page.items().size());
    assertEquals(
        ChampionshipCursor.encode(page.items().get(19).createdAt(), page.items().get(19).id()),
        page.nextCursor());
  }

  @Test
  void acceptsAValidCustomPageSizeAndCursorAndEndsTheLastPage() {
    Instant cursorTime = Instant.parse("2026-12-16T12:00:00.123456Z");
    UUID cursorId = UUID.randomUUID();
    String cursor = ChampionshipCursor.encode(cursorTime, cursorId);
    CapturingQueryRepository repository = new CapturingQueryRepository(items(3));
    ListChampionships useCase = useCase(Optional.of(USER), repository, new AtomicInteger());

    ChampionshipPage page = useCase.execute(3, cursor).await().indefinitely();

    assertEquals(4, repository.fetchLimit);
    assertEquals(Optional.of(new ChampionshipCursor(cursorTime, cursorId)), repository.cursor);
    assertEquals(3, page.items().size());
    assertNull(page.nextCursor());
  }

  @Test
  void rejectsInvalidPageSizesAndCursorsBeforeQuerying() {
    CapturingQueryRepository repository = new CapturingQueryRepository(List.of());
    ListChampionships useCase = useCase(Optional.of(USER), repository, new AtomicInteger());

    assertThrows(
        InvalidChampionshipPageSizeException.class,
        () -> useCase.execute(0, null).await().indefinitely());
    assertThrows(
        InvalidChampionshipPageSizeException.class,
        () -> useCase.execute(101, null).await().indefinitely());
    assertThrows(
        InvalidChampionshipCursorException.class,
        () -> useCase.execute(20, "broken").await().indefinitely());
    assertNull(repository.userId);
  }

  @Test
  void doesNotReturnRowsWhenTheAuthenticatedIdentityIsNotProvisioned() {
    CapturingQueryRepository repository = new CapturingQueryRepository(List.of());
    ListChampionships useCase = useCase(Optional.empty(), repository, new AtomicInteger());

    assertThrows(
        LocalIdentityNotProvisionedException.class,
        () -> useCase.execute(20, null).await().indefinitely());
    assertNull(repository.userId);
  }

  private static ListChampionships useCase(
      Optional<User> user, CapturingQueryRepository queryRepository, AtomicInteger sessionCount) {
    CurrentIdentityProvider identities = () -> IDENTITY;
    UserRepository users =
        new UserRepository() {
          @Override
          public Uni<Optional<User>> findByIssuerAndSubject(String issuer, String subject) {
            assertEquals(IDENTITY.issuer(), issuer);
            assertEquals(IDENTITY.subject(), subject);
            return Uni.createFrom().item(user);
          }

          @Override
          public Uni<Optional<User>> findById(UUID id) {
            return Uni.createFrom().item(user.filter(value -> value.id().equals(id)));
          }

          @Override
          public Uni<Void> insert(User ignored) {
            throw new UnsupportedOperationException("list queries do not insert users");
          }
        };
    ReactiveUnitOfWork unitOfWork =
        new ReactiveUnitOfWork() {
          @Override
          public <T> Uni<T> withSession(java.util.function.Supplier<Uni<T>> work) {
            sessionCount.incrementAndGet();
            return work.get();
          }

          @Override
          public <T> Uni<T> withTransaction(java.util.function.Supplier<Uni<T>> work) {
            throw new UnsupportedOperationException("list queries do not open transactions");
          }
        };
    return new ListChampionships(identities, users, queryRepository, unitOfWork);
  }

  private static List<ChampionshipListItem> items(int count) {
    List<ChampionshipListItem> result = new ArrayList<>();
    for (int index = 0; index < count; index++) {
      result.add(
          new ChampionshipListItem(
              UUID.nameUUIDFromBytes(Integer.toString(index).getBytes()),
              "Cup " + index,
              null,
              null,
              null,
              ChampionshipStatus.DRAFT,
              false,
              MembershipRole.OWNER,
              Instant.parse("2026-12-16T12:00:00Z").minusSeconds(index)));
    }
    return result;
  }

  private static class CapturingQueryRepository implements ChampionshipQueryRepository {
    private final List<ChampionshipListItem> rows;
    private UUID userId;
    private int fetchLimit;
    private Optional<ChampionshipCursor> cursor;

    private CapturingQueryRepository(List<ChampionshipListItem> rows) {
      this.rows = rows;
    }

    @Override
    public Uni<List<ChampionshipListItem>> listByMember(
        UUID userId, int fetchLimit, Optional<ChampionshipCursor> cursor) {
      this.userId = userId;
      this.fetchLimit = fetchLimit;
      this.cursor = cursor;
      return Uni.createFrom().item(rows);
    }

    @Override
    public Uni<Optional<ChampionshipDetails>> findDetailsByMember(
        UUID championshipId, UUID userId) {
      throw new UnsupportedOperationException("listing does not query championship details");
    }
  }
}
