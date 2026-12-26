package br.com.squadra.application.championship.command;

import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.port.ChampionshipMemberRepository;
import br.com.squadra.application.championship.port.ChampionshipRepository;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.model.AuthenticatedIdentity;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.championship.Championship;
import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.domain.championship.MembershipRole;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Objects;

@ApplicationScoped
public class CreateChampionship {

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ChampionshipRepository championships;
  private final ChampionshipMemberRepository members;
  private final ReactiveUnitOfWork unitOfWork;

  @Inject
  public CreateChampionship(
      CurrentIdentityProvider identities,
      UserRepository users,
      ChampionshipRepository championships,
      ChampionshipMemberRepository members,
      ReactiveUnitOfWork unitOfWork) {
    this.identities = identities;
    this.users = users;
    this.championships = championships;
    this.members = members;
    this.unitOfWork = unitOfWork;
  }

  public Uni<Championship> execute(CreateChampionshipCommand command) {
    Objects.requireNonNull(command, "command is required");
    AuthenticatedIdentity identity = identities.currentIdentity();
    return unitOfWork.withTransaction(() ->
        users
            .findByIssuerAndSubject(identity.issuer(), identity.subject())
            .flatMap(optionalUser -> {
              var user = optionalUser.orElseThrow(LocalIdentityNotProvisionedException::new);
              Instant now = Instant.now();
              Championship championship =
                  Championship.create(
                      command.name(),
                      command.description(),
                      command.startDate(),
                      command.endDate(),
                      command.location(),
                      command.timeZone(),
                      now);
              ChampionshipMember owner =
                  new ChampionshipMember(
                      championship.id(), user.id(), MembershipRole.OWNER, now, now, 0);
              return championships
                  .insert(championship)
                  .chain(() -> members.insert(owner))
                  .replaceWith(championship);
            }));
  }

  public record CreateChampionshipCommand(
      String name,
      String description,
      LocalDate startDate,
      LocalDate endDate,
      String location,
      String timeZone) {}
}
