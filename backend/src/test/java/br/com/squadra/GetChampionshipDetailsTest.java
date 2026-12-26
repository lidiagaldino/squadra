package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.port.ChampionshipQueryRepository;
import br.com.squadra.application.championship.query.GetChampionshipDetails;
import br.com.squadra.application.championship.query.model.ChampionshipDetails;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.model.AuthenticatedIdentity;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.championship.Championship;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.domain.user.User;
import io.smallrye.mutiny.Uni;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class GetChampionshipDetailsTest {

  private static final UUID CHAMPIONSHIP_ID = UUID.randomUUID();
  private static final AuthenticatedIdentity IDENTITY =
      new AuthenticatedIdentity("https://issuer.example/", "organizer", null, null);
  private static final User USER =
      new User(UUID.randomUUID(), IDENTITY.issuer(), IDENTITY.subject(), null, null, Instant.EPOCH);
  private static final Championship CHAMPIONSHIP =
      Championship.create("Private cup", null, null, null, null, null, Instant.EPOCH);

  @Test
  void usesValidatedLocalIdentityAndAReadOnlySession() {
    AtomicInteger sessions = new AtomicInteger();
    CapturingRepository repository = new CapturingRepository(Optional.of(details()));
    GetChampionshipDetails useCase = useCase(Optional.of(USER), repository, sessions);

    ChampionshipDetails result = useCase.execute(CHAMPIONSHIP_ID).await().indefinitely();

    assertEquals(1, sessions.get());
    assertEquals(CHAMPIONSHIP_ID, repository.championshipId);
    assertEquals(USER.id(), repository.userId);
    assertEquals(MembershipRole.OWNER, result.membershipRole());
  }

  @Test
  void mapsAnUnprovisionedLocalIdentityWithoutQueryingMemberships() {
    CapturingRepository repository = new CapturingRepository(Optional.empty());
    GetChampionshipDetails useCase = useCase(Optional.empty(), repository, new AtomicInteger());

    assertThrows(
        LocalIdentityNotProvisionedException.class,
        () -> useCase.execute(CHAMPIONSHIP_ID).await().indefinitely());
    assertNull(repository.userId);
  }

  @Test
  void mapsMissingOrOutOfScopeChampionshipToTheSameNotFoundResult() {
    CapturingRepository repository = new CapturingRepository(Optional.empty());
    GetChampionshipDetails useCase = useCase(Optional.of(USER), repository, new AtomicInteger());

    assertThrows(
        ChampionshipNotFoundException.class,
        () -> useCase.execute(CHAMPIONSHIP_ID).await().indefinitely());
    assertEquals(USER.id(), repository.userId);
  }

  @Test
  void rejectsMissingChampionshipIdentifiers() {
    GetChampionshipDetails useCase =
        useCase(Optional.of(USER), new CapturingRepository(Optional.empty()), new AtomicInteger());
    assertThrows(NullPointerException.class, () -> useCase.execute(null));
  }

  private static GetChampionshipDetails useCase(
      Optional<User> user, CapturingRepository query, AtomicInteger sessions) {
    CurrentIdentityProvider identityProvider = () -> IDENTITY;
    UserRepository users =
        new UserRepository() {
          @Override
          public Uni<Optional<User>> findByIssuerAndSubject(String issuer, String subject) {
            assertEquals(IDENTITY.issuer(), issuer);
            assertEquals(IDENTITY.subject(), subject);
            return Uni.createFrom().item(user);
          }

          @Override
          public Uni<Optional<User>> findById(java.util.UUID id) {
            return Uni.createFrom().item(user.filter(value -> value.id().equals(id)));
          }

          @Override
          public Uni<Void> insert(User ignored) {
            throw new UnsupportedOperationException("details are read-only");
          }
        };
    ReactiveUnitOfWork unitOfWork =
        new ReactiveUnitOfWork() {
          @Override
          public <T> Uni<T> withSession(java.util.function.Supplier<Uni<T>> work) {
            sessions.incrementAndGet();
            return work.get();
          }

          @Override
          public <T> Uni<T> withTransaction(java.util.function.Supplier<Uni<T>> work) {
            throw new UnsupportedOperationException("details are read-only");
          }
        };
    return new GetChampionshipDetails(identityProvider, users, query, unitOfWork);
  }

  private static ChampionshipDetails details() {
    Championship championship =
        new Championship(
            CHAMPIONSHIP_ID,
            CHAMPIONSHIP.name(),
            CHAMPIONSHIP.description(),
            CHAMPIONSHIP.startDate(),
            CHAMPIONSHIP.endDate(),
            CHAMPIONSHIP.location(),
            CHAMPIONSHIP.timeZone(),
            CHAMPIONSHIP.status(),
            CHAMPIONSHIP.published(),
            CHAMPIONSHIP.createdAt(),
            CHAMPIONSHIP.updatedAt(),
            0);
    return new ChampionshipDetails(championship, MembershipRole.OWNER);
  }

  private static class CapturingRepository implements ChampionshipQueryRepository {
    private final Optional<ChampionshipDetails> result;
    private UUID championshipId;
    private UUID userId;

    private CapturingRepository(Optional<ChampionshipDetails> result) {
      this.result = result;
    }

    @Override
    public Uni<
            java.util.List<
                br.com.squadra.application.championship.query.model.ChampionshipListItem>>
        listByMember(
            UUID ignoredUserId,
            int ignoredFetchLimit,
            Optional<br.com.squadra.application.championship.member.query.model.ChampionshipCursor>
                ignoredCursor) {
      throw new UnsupportedOperationException("details do not list championships");
    }

    @Override
    public Uni<Optional<ChampionshipDetails>> findDetailsByMember(UUID id, UUID memberId) {
      championshipId = id;
      userId = memberId;
      return Uni.createFrom().item(result);
    }
  }
}
