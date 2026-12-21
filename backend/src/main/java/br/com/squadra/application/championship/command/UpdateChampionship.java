package br.com.squadra.application.championship.command;

import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.ChampionshipVersionConflictException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.command.model.ChampionshipPatch;
import br.com.squadra.application.championship.port.ChampionshipQueryRepository;
import br.com.squadra.application.championship.port.ChampionshipRepository;
import br.com.squadra.application.championship.query.model.ChampionshipDetails;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.application.user.port.CurrentIdentityProvider;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.championship.Championship;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@ApplicationScoped
public class UpdateChampionship {

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ChampionshipQueryRepository queries;
  private final ChampionshipRepository championships;
  private final ReactiveUnitOfWork unitOfWork;

  @Inject
  public UpdateChampionship(
      CurrentIdentityProvider identities,
      UserRepository users,
      ChampionshipQueryRepository queries,
      ChampionshipRepository championships,
      ReactiveUnitOfWork unitOfWork) {
    this.identities = identities;
    this.users = users;
    this.queries = queries;
    this.championships = championships;
    this.unitOfWork = unitOfWork;
  }

  public Uni<ChampionshipDetails> execute(
      UUID championshipId, long expectedVersion, ChampionshipPatch patch) {
    Objects.requireNonNull(championshipId, "championshipId is required");
    Objects.requireNonNull(patch, "patch is required");
    return unitOfWork.withTransaction(() ->
        authorizedDetails(championshipId)
            .flatMap(details -> {
              Championship current = details.championship();
              if (current.version() != expectedVersion) {
                return Uni.createFrom().failure(new ChampionshipVersionConflictException());
              }
              Championship updated = apply(current, patch);
              if (sameMetadata(current, updated)) {
                return Uni.createFrom().item(details);
              }
              return championships
                  .update(updated, expectedVersion)
                  .map(version ->
                      new ChampionshipDetails(updated.withVersion(version), details.access()));
            }));
  }

  public Uni<Void> requireEditAccess(UUID championshipId) {
    Objects.requireNonNull(championshipId, "championshipId is required");
    return unitOfWork.withSession(() -> authorizedDetails(championshipId).replaceWithVoid());
  }

  private Uni<ChampionshipDetails> authorizedDetails(UUID championshipId) {
    var identity = identities.currentIdentity();
    return users
        .findByIssuerAndSubject(identity.issuer(), identity.subject())
        .flatMap(optionalUser -> {
          var user = optionalUser.orElseThrow(LocalIdentityNotProvisionedException::new);
          return queries
              .findDetailsByMember(championshipId, user.id())
              .map(optionalDetails ->
                  optionalDetails.orElseThrow(ChampionshipNotFoundException::new))
              .invoke(details -> {
                if (!details.access().canEditChampionship()) {
                  throw new InsufficientChampionshipPermissionException();
                }
              });
        });
  }

  private Championship apply(Championship current, ChampionshipPatch patch) {
    return current.withMetadata(
        value(patch.name(), current.name()),
        value(patch.description(), current.description()),
        value(patch.startDate(), current.startDate()),
        value(patch.endDate(), current.endDate()),
        value(patch.location(), current.location()),
        value(patch.timeZone(), current.timeZone()),
        Instant.now());
  }

  private <T> T value(ChampionshipPatch.Field<T> field, T current) {
    return field.supplied() ? field.value() : current;
  }

  private boolean sameMetadata(Championship current, Championship updated) {
    return current.name().equals(updated.name())
        && Objects.equals(current.description(), updated.description())
        && Objects.equals(current.startDate(), updated.startDate())
        && Objects.equals(current.endDate(), updated.endDate())
        && Objects.equals(current.location(), updated.location())
        && current.timeZone().equals(updated.timeZone());
  }
}
