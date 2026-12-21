package br.com.squadra.application.athlete.command;

import br.com.squadra.application.access.port.BusinessAuditEventRepository;
import br.com.squadra.application.athlete.AthleteAuthorization;
import br.com.squadra.application.athlete.AthleteFailure;
import br.com.squadra.application.athlete.port.AthleteRepository;
import br.com.squadra.application.championship.MembershipConcurrency;
import br.com.squadra.application.championship.MembershipVersionPrecondition;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.domain.access.BusinessAuditAction;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Clock;
import java.util.Set;
import java.util.UUID;

@ApplicationScoped
public class RemoveAthlete {

  private final AthleteAuthorization authorization;
  private final AthleteRepository athletes;
  private final BusinessAuditEventRepository audit;
  private final ReactiveUnitOfWork unitOfWork;
  private final Clock clock;

  @Inject
  public RemoveAthlete(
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

  public Uni<Void> execute(
      UUID championshipId,
      UUID athleteId,
      MembershipVersionPrecondition ifMatch,
      String justification) {
    return unitOfWork.withTransaction(() ->
        authorization
            .requireManage(championshipId)
            .flatMap(actorUserId ->
                athletes
                    .findByChampionshipAndId(championshipId, athleteId, true)
                    .map(optional ->
                        optional.orElseThrow(
                            () -> new AthleteFailure(AthleteFailure.Code.NOT_FOUND)))
                    .flatMap(current -> {
                      final long expectedVersion;
                      final String reason;
                      try {
                        expectedVersion = MembershipConcurrency.expectedVersion(ifMatch);
                      } catch (RuntimeException exception) {
                        return Uni.createFrom().failure(exception);
                      }
                      if (current.version() != expectedVersion) {
                        return Uni.createFrom()
                            .failure(new AthleteFailure(AthleteFailure.Code.VERSION_STALE));
                      }
                      try {
                        reason = AthleteCommandSupport.justification(justification);
                      } catch (IllegalArgumentException exception) {
                        return Uni.createFrom()
                            .failure(new AthleteFailure(AthleteFailure.Code.INVALID_JUSTIFICATION));
                      }
                      return athletes
                          .delete(current, expectedVersion)
                          .chain(() ->
                              audit.append(
                                  AthleteCommandSupport.event(
                                      championshipId,
                                      actorUserId,
                                      athleteId,
                                      BusinessAuditAction.ATHLETE_DELETED,
                                      Set.of("registration"),
                                      reason,
                                      AthleteCommandSupport.now(clock))));
                    })));
  }
}
