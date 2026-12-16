package br.com.squadra.application.user;

import br.com.squadra.domain.user.User;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Instant;
import java.util.UUID;

@ApplicationScoped
public class ProvisionCurrentUser {

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ReactiveUnitOfWork unitOfWork;

  @Inject
  public ProvisionCurrentUser(
      CurrentIdentityProvider identities, UserRepository users, ReactiveUnitOfWork unitOfWork) {
    this.identities = identities;
    this.users = users;
    this.unitOfWork = unitOfWork;
  }

  public Uni<ProvisionedUser> execute() {
    AuthenticatedIdentity identity = identities.currentIdentity();
    User candidate =
        new User(
            UUID.randomUUID(),
            identity.issuer(),
            identity.subject(),
            identity.email(),
            identity.displayName(),
            Instant.now());

    return unitOfWork
        .withTransaction(() ->
            users
                .findByIssuerAndSubject(identity.issuer(), identity.subject())
                .flatMap(existing -> {
                  if (existing.isPresent()) {
                    return Uni.createFrom()
                        .item(new ProvisionedUser(existing.orElseThrow(), false));
                  }
                  return users.insert(candidate).replaceWith(new ProvisionedUser(candidate, true));
                }))
        .onFailure(UserIdentityConflictException.class)
        .recoverWithUni(conflict -> findCommittedIdentity(identity, conflict));
  }

  private Uni<ProvisionedUser> findCommittedIdentity(
      AuthenticatedIdentity identity, Throwable conflict) {
    return unitOfWork
        .withSession(() -> users.findByIssuerAndSubject(identity.issuer(), identity.subject()))
        .flatMap(existing ->
            existing
                .map(user -> Uni.createFrom().item(new ProvisionedUser(user, false)))
                .orElseGet(() -> Uni.createFrom().failure(conflict)));
  }
}
