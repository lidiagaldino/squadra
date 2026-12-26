package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.GetCurrentUser;
import br.com.squadra.application.user.ProvisionCurrentUser;
import br.com.squadra.application.user.UserIdentityConflictException;
import br.com.squadra.application.user.model.AuthenticatedIdentity;
import br.com.squadra.application.user.model.ProvisionedUser;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.user.User;
import io.smallrye.mutiny.Uni;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class IdentityUseCasesTest {

  private static final AuthenticatedIdentity IDENTITY =
      new AuthenticatedIdentity("https://issuer.example/", "subject-1", null, null);

  @Test
  void authenticatedIdentityRequiresAnIssuerAndSubject() {
    assertThrows(
        IllegalArgumentException.class,
        () -> new AuthenticatedIdentity(" ", "subject", null, null));
    assertThrows(
        IllegalArgumentException.class, () -> new AuthenticatedIdentity("issuer", "", null, null));
  }

  @Test
  void provisionsAnIdentityOnceAndKeepsItsUuid() {
    InMemoryUsers users = new InMemoryUsers();
    ImmediateUnitOfWork unitOfWork = new ImmediateUnitOfWork();
    ProvisionCurrentUser provision = new ProvisionCurrentUser(() -> IDENTITY, users, unitOfWork);

    ProvisionedUser first = provision.execute().await().indefinitely();
    ProvisionedUser repeated = provision.execute().await().indefinitely();

    assertTrue(first.created());
    assertFalse(repeated.created());
    assertEquals(first.user().id(), repeated.user().id());
    assertNull(first.user().email());
    assertNull(first.user().displayName());
    assertEquals(2, unitOfWork.transactions.get());
  }

  @Test
  void recoversAUniqueRaceByReadingTheCommittedIdentityInANewSession() {
    User winner = user(UUID.randomUUID());
    AtomicInteger lookups = new AtomicInteger();
    UserRepository racingRepository =
        new UserRepository() {
          @Override
          public Uni<Optional<User>> findByIssuerAndSubject(String issuer, String subject) {
            return Uni.createFrom()
                .item(lookups.incrementAndGet() == 1 ? Optional.empty() : Optional.of(winner));
          }

          @Override
          public Uni<Optional<User>> findById(java.util.UUID id) {
            return Uni.createFrom().item(Optional.of(winner).filter(user -> user.id().equals(id)));
          }

          @Override
          public Uni<Void> insert(User candidate) {
            return Uni.createFrom().failure(new UserIdentityConflictException());
          }
        };
    ImmediateUnitOfWork unitOfWork = new ImmediateUnitOfWork();
    ProvisionCurrentUser provision =
        new ProvisionCurrentUser(() -> IDENTITY, racingRepository, unitOfWork);

    ProvisionedUser result = provision.execute().await().indefinitely();

    assertFalse(result.created());
    assertEquals(winner.id(), result.user().id());
    assertEquals(1, unitOfWork.transactions.get());
    assertEquals(1, unitOfWork.sessions.get());
  }

  @Test
  void getsCurrentIdentityInsideAReactiveReadSession() {
    User user = user(UUID.randomUUID());
    InMemoryUsers users = new InMemoryUsers();
    users.rows.put(new IdentityKey(IDENTITY.issuer(), IDENTITY.subject()), user);
    ImmediateUnitOfWork unitOfWork = new ImmediateUnitOfWork();
    GetCurrentUser getCurrentUser = new GetCurrentUser(() -> IDENTITY, users, unitOfWork);

    assertEquals(Optional.of(user), getCurrentUser.execute().await().indefinitely());
    assertEquals(1, unitOfWork.sessions.get());
    assertEquals(0, unitOfWork.transactions.get());
  }

  @Test
  void reportsAnUnprovisionedIdentityAsEmptyWithoutOpeningATransaction() {
    ImmediateUnitOfWork unitOfWork = new ImmediateUnitOfWork();
    GetCurrentUser getCurrentUser =
        new GetCurrentUser(() -> IDENTITY, new InMemoryUsers(), unitOfWork);

    assertTrue(getCurrentUser.execute().await().indefinitely().isEmpty());
    assertEquals(1, unitOfWork.sessions.get());
    assertEquals(0, unitOfWork.transactions.get());
  }

  private static User user(UUID id) {
    return new User(id, IDENTITY.issuer(), IDENTITY.subject(), null, null, Instant.now());
  }

  private record IdentityKey(String issuer, String subject) {}

  private static final class InMemoryUsers implements UserRepository {

    private final Map<IdentityKey, User> rows = new HashMap<>();

    @Override
    public Uni<Optional<User>> findByIssuerAndSubject(String issuer, String subject) {
      return Uni.createFrom().item(Optional.ofNullable(rows.get(new IdentityKey(issuer, subject))));
    }

    @Override
    public Uni<Optional<User>> findById(java.util.UUID id) {
      return Uni.createFrom()
          .item(rows.values().stream().filter(user -> user.id().equals(id)).findFirst());
    }

    @Override
    public Uni<Void> insert(User user) {
      IdentityKey key = new IdentityKey(user.issuer(), user.subject());
      if (rows.containsKey(key)) {
        return Uni.createFrom().failure(new UserIdentityConflictException());
      }
      rows.put(key, user);
      return Uni.createFrom().voidItem();
    }
  }

  private static final class ImmediateUnitOfWork implements ReactiveUnitOfWork {

    private final AtomicInteger sessions = new AtomicInteger();
    private final AtomicInteger transactions = new AtomicInteger();

    @Override
    public <T> Uni<T> withSession(java.util.function.Supplier<Uni<T>> work) {
      sessions.incrementAndGet();
      return work.get();
    }

    @Override
    public <T> Uni<T> withTransaction(java.util.function.Supplier<Uni<T>> work) {
      transactions.incrementAndGet();
      return work.get();
    }
  }
}
