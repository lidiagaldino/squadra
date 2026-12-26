package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.command.CreateChampionship;
import br.com.squadra.application.championship.port.ChampionshipMemberRepository;
import br.com.squadra.application.championship.port.ChampionshipRepository;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.model.AuthenticatedIdentity;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.championship.Championship;
import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.domain.user.User;
import io.smallrye.mutiny.Uni;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CreateChampionshipUseCaseTest {

  private static final AuthenticatedIdentity IDENTITY =
      new AuthenticatedIdentity("https://issuer.example/", "current-subject", null, null);

  @Test
  void createsChampionshipAndOwnerInOneReactiveTransactionFromCurrentIdentity() {
    User user =
        new User(
            UUID.randomUUID(), IDENTITY.issuer(), IDENTITY.subject(), null, null, Instant.now());
    List<Object> persisted = new ArrayList<>();
    DirectUnitOfWork unitOfWork = new DirectUnitOfWork();
    CreateChampionship useCase = useCase(Optional.of(user), persisted, unitOfWork);

    Championship created = useCase.execute(command()).await().indefinitely();

    assertEquals(1, unitOfWork.transactions);
    assertEquals(0, unitOfWork.sessions);
    assertEquals(2, persisted.size());
    assertEquals(created, persisted.get(0));
    ChampionshipMember owner = (ChampionshipMember) persisted.get(1);
    assertEquals(created.id(), owner.championshipId());
    assertEquals(user.id(), owner.userId());
    assertEquals(MembershipRole.OWNER, owner.role());
  }

  @Test
  void refusesToCreateWhenLocalIdentityHasNotBeenProvisioned() {
    List<Object> persisted = new ArrayList<>();
    CreateChampionship useCase = useCase(Optional.empty(), persisted, new DirectUnitOfWork());

    assertThrows(
        LocalIdentityNotProvisionedException.class,
        () -> useCase.execute(command()).await().indefinitely());
    assertEquals(List.of(), persisted);
  }

  @Test
  void propagatesMembershipFailureSoTheUnitOfWorkCanRollBack() {
    User user =
        new User(
            UUID.randomUUID(), IDENTITY.issuer(), IDENTITY.subject(), null, null, Instant.now());
    List<Object> persisted = new ArrayList<>();
    DirectUnitOfWork unitOfWork = new DirectUnitOfWork();
    CreateChampionship useCase =
        new CreateChampionship(
            () -> IDENTITY,
            userRepository(Optional.of(user)),
            new ChampionshipRepository() {
              @Override
              public Uni<Void> insert(Championship championship) {
                persisted.add(championship);
                return Uni.createFrom().voidItem();
              }

              @Override
              public Uni<Long> update(Championship ignored, long expectedVersion) {
                throw new UnsupportedOperationException("creation does not update championships");
              }
            },
            new ChampionshipMemberRepository() {
              @Override
              public Uni<Void> insert(ChampionshipMember member) {
                return Uni.createFrom()
                    .failure(new IllegalStateException("membership persistence failed"));
              }

              @Override
              public Uni<Optional<ChampionshipMember>> findByChampionshipAndUser(
                  UUID championshipId, UUID userId) {
                return Uni.createFrom().item(Optional.empty());
              }

              @Override
              public Uni<Optional<ChampionshipMember>> findByChampionshipAndUserForUpdate(
                  UUID championshipId, UUID userId) {
                return Uni.createFrom().item(Optional.empty());
              }

              @Override
              public Uni<List<ChampionshipMember>> listByChampionship(
                  UUID championshipId,
                  int fetchLimit,
                  Optional<
                          br.com.squadra.application.championship.member.query.model
                              .ChampionshipCursor>
                      cursor) {
                return Uni.createFrom().item(List.of());
              }

              @Override
              public Uni<ChampionshipMember> advanceVersion(
                  UUID championshipId, UUID userId, Instant updatedAt) {
                return Uni.createFrom().failure(new UnsupportedOperationException());
              }

              @Override
              public Uni<Void> remove(UUID championshipId, UUID userId) {
                return Uni.createFrom().voidItem();
              }
            },
            unitOfWork);

    assertThrows(
        IllegalStateException.class, () -> useCase.execute(command()).await().indefinitely());
    assertEquals(1, unitOfWork.transactions);
  }

  private CreateChampionship useCase(
      Optional<User> user, List<Object> persisted, DirectUnitOfWork unitOfWork) {
    return new CreateChampionship(
        () -> IDENTITY,
        userRepository(user),
        new ChampionshipRepository() {
          @Override
          public Uni<Void> insert(Championship championship) {
            persisted.add(championship);
            return Uni.createFrom().voidItem();
          }

          @Override
          public Uni<Long> update(Championship ignored, long expectedVersion) {
            throw new UnsupportedOperationException("creation does not update championships");
          }
        },
        new ChampionshipMemberRepository() {
          @Override
          public Uni<Void> insert(ChampionshipMember member) {
            persisted.add(member);
            return Uni.createFrom().voidItem();
          }

          @Override
          public Uni<Optional<ChampionshipMember>> findByChampionshipAndUser(
              UUID championshipId, UUID userId) {
            return Uni.createFrom().item(Optional.empty());
          }

          @Override
          public Uni<Optional<ChampionshipMember>> findByChampionshipAndUserForUpdate(
              UUID championshipId, UUID userId) {
            return Uni.createFrom().item(Optional.empty());
          }

          @Override
          public Uni<List<ChampionshipMember>> listByChampionship(
              UUID championshipId,
              int fetchLimit,
              Optional<
                      br.com.squadra.application.championship.member.query.model.ChampionshipCursor>
                  cursor) {
            return Uni.createFrom().item(List.of());
          }

          @Override
          public Uni<ChampionshipMember> advanceVersion(
              UUID championshipId, UUID userId, Instant updatedAt) {
            return Uni.createFrom().failure(new UnsupportedOperationException());
          }

          @Override
          public Uni<Void> remove(UUID championshipId, UUID userId) {
            return Uni.createFrom().voidItem();
          }
        },
        unitOfWork);
  }

  private UserRepository userRepository(Optional<User> user) {
    return new UserRepository() {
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
      public Uni<Void> insert(User user) {
        return Uni.createFrom().voidItem();
      }
    };
  }

  private CreateChampionship.CreateChampionshipCommand command() {
    return new CreateChampionship.CreateChampionshipCommand(
        "Final Cup", null, null, null, null, "America/Sao_Paulo");
  }

  private static class DirectUnitOfWork implements ReactiveUnitOfWork {
    int sessions;
    int transactions;

    @Override
    public <T> Uni<T> withSession(java.util.function.Supplier<Uni<T>> work) {
      sessions++;
      return work.get();
    }

    @Override
    public <T> Uni<T> withTransaction(java.util.function.Supplier<Uni<T>> work) {
      transactions++;
      return work.get();
    }
  }
}
