package br.com.squadra.application.championship.query;

import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.port.ChampionshipQueryRepository;
import br.com.squadra.application.championship.query.model.ChampionshipDetails;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.Objects;
import java.util.UUID;

@ApplicationScoped
public class GetChampionshipDetails {

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ChampionshipQueryRepository championships;
  private final ReactiveUnitOfWork unitOfWork;

  @Inject
  public GetChampionshipDetails(
      CurrentIdentityProvider identities,
      UserRepository users,
      ChampionshipQueryRepository championships,
      ReactiveUnitOfWork unitOfWork) {
    this.identities = identities;
    this.users = users;
    this.championships = championships;
    this.unitOfWork = unitOfWork;
  }

  public Uni<ChampionshipDetails> execute(UUID championshipId) {
    Objects.requireNonNull(championshipId, "championshipId is required");
    var identity = identities.currentIdentity();
    return unitOfWork.withSession(() ->
        users
            .findByIssuerAndSubject(identity.issuer(), identity.subject())
            .flatMap(optionalUser -> {
              var user = optionalUser.orElseThrow(LocalIdentityNotProvisionedException::new);
              return championships
                  .findDetailsByMember(championshipId, user.id())
                  .map(details -> details.orElseThrow(ChampionshipNotFoundException::new));
            }));
  }
}
