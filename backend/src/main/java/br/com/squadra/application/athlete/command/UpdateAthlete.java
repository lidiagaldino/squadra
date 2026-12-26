package br.com.squadra.application.athlete.command;

import br.com.squadra.application.access.port.BusinessAuditEventRepository;
import br.com.squadra.application.athlete.AthleteAuthorization;
import br.com.squadra.application.athlete.AthleteFailure;
import br.com.squadra.application.athlete.PotentialDuplicateAthleteException;
import br.com.squadra.application.athlete.port.AthleteRepository;
import br.com.squadra.application.championship.MembershipConcurrency;
import br.com.squadra.application.championship.MembershipVersionPrecondition;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.domain.access.BusinessAuditAction;
import br.com.squadra.domain.athlete.Athlete;
import br.com.squadra.domain.athlete.InvalidAthleteException;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Clock;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@ApplicationScoped
public class UpdateAthlete {

  private final AthleteAuthorization authorization;
  private final AthleteRepository athletes;
  private final BusinessAuditEventRepository audit;
  private final ReactiveUnitOfWork unitOfWork;
  private final Clock clock;

  @Inject
  public UpdateAthlete(
      AthleteAuthorization authorization,
      AthleteRepository athletes,
      BusinessAuditEventRepository audit,
      ReactiveUnitOfWork unitOfWork,
      Clock clock) {
    this.authorization = authorization;
    this.athletes = athletes;
    this.audit = audit;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  public Uni<Athlete> execute(
      UUID championshipId,
      UUID athleteId,
      MembershipVersionPrecondition ifMatch,
      String rawFullName,
      boolean confirmEquivalentName,
      String justification) {
    return unitOfWork.withTransaction(() ->
        authorization
            .requireManage(championshipId)
            .flatMap(actorUserId ->
                findForUpdate(championshipId, athleteId)
                    .flatMap(current -> {
                      final long expectedVersion;
                      try {
                        expectedVersion = MembershipConcurrency.expectedVersion(ifMatch);
                      } catch (RuntimeException exception) {
                        return Uni.createFrom().failure(exception);
                      }
                      if (current.version() != expectedVersion) {
                        return Uni.createFrom()
                            .failure(new AthleteFailure(AthleteFailure.Code.VERSION_STALE));
                      }
                      final Athlete renamed;
                      try {
                        renamed = current.rename(rawFullName, AthleteCommandSupport.now(clock));
                      } catch (InvalidAthleteException exception) {
                        return Uni.createFrom().failure(exception);
                      }
                      if (current.fullName().equals(renamed.fullName())) {
                        if (justification != null) {
                          try {
                            AthleteCommandSupport.justification(justification);
                          } catch (IllegalArgumentException exception) {
                            return Uni.createFrom()
                                .failure(
                                    new AthleteFailure(AthleteFailure.Code.INVALID_JUSTIFICATION));
                          }
                        }
                        return Uni.createFrom().item(current);
                      }
                      final String reason;
                      try {
                        reason = AthleteCommandSupport.justification(justification);
                      } catch (IllegalArgumentException exception) {
                        return Uni.createFrom()
                            .failure(new AthleteFailure(AthleteFailure.Code.INVALID_JUSTIFICATION));
                      }
                      return athletes
                          .lockCanonicalName(championshipId, renamed.canonicalName())
                          .chain(() ->
                              athletes.findEquivalentName(
                                  championshipId, renamed.canonicalName(), Optional.of(athleteId)))
                          .flatMap(candidates -> {
                            if (!confirmEquivalentName && !candidates.isEmpty()) {
                              return Uni.createFrom()
                                  .failure(new PotentialDuplicateAthleteException(candidates));
                            }
                            return athletes
                                .update(renamed, expectedVersion)
                                .flatMap(updated ->
                                    audit
                                        .append(
                                            AthleteCommandSupport.event(
                                                championshipId,
                                                actorUserId,
                                                athleteId,
                                                BusinessAuditAction.ATHLETE_UPDATED,
                                                Set.of("fullName"),
                                                reason,
                                                AthleteCommandSupport.now(clock)))
                                        .replaceWith(updated));
                          });
                    })));
  }

  private Uni<Athlete> findForUpdate(UUID championshipId, UUID athleteId) {
    return athletes
        .findByChampionshipAndId(championshipId, athleteId, true)
        .map(optional ->
            optional.orElseThrow(() -> new AthleteFailure(AthleteFailure.Code.NOT_FOUND)));
  }
}
