package br.com.squadra.application.user;

import br.com.squadra.domain.user.User;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.Optional;

@ApplicationScoped
public class GetCurrentUser {

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ReactiveUnitOfWork unitOfWork;

  @Inject
  public GetCurrentUser(
      CurrentIdentityProvider identities, UserRepository users, ReactiveUnitOfWork unitOfWork) {
    this.identities = identities;
    this.users = users;
    this.unitOfWork = unitOfWork;
  }

  public Uni<Optional<User>> execute() {
    AuthenticatedIdentity identity = identities.currentIdentity();
    return unitOfWork.withSession(
        () -> users.findByIssuerAndSubject(identity.issuer(), identity.subject()));
  }
}
