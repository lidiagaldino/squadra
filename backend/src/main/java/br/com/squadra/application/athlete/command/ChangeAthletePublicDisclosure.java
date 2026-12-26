package br.com.squadra.application.athlete.command;

import br.com.squadra.application.access.port.BusinessAuditEventRepository;
import br.com.squadra.application.athlete.AthleteAuthorization;
import br.com.squadra.application.athlete.AthleteFailure;
import br.com.squadra.application.athlete.port.AthleteRepository;
import br.com.squadra.application.championship.MembershipConcurrency;
import br.com.squadra.application.championship.MembershipVersionPrecondition;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.domain.access.BusinessAuditAction;
import br.com.squadra.domain.athlete.Athlete;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Clock;
import java.util.Set;
import java.util.UUID;

@ApplicationScoped
public class ChangeAthletePublicDisclosure {

  private final AthleteAuthorization authorization;
  private final AthleteRepository athletes;
  private final BusinessAuditEventRepository audit;
  private final ReactiveUnitOfWork unitOfWork;
  private final Clock clock;

  @Inject
  public ChangeAthletePublicDisclosure(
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
      boolean authorized,
      boolean attestsAdultEligibility,
      boolean attestsAuthorizationObtained,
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
                      try {
                        expectedVersion = MembershipConcurrency.expectedVersion(ifMatch);
                      } catch (RuntimeException exception) {
                        return Uni.createFrom().failure(exception);
                      }
                      if (current.version() != expectedVersion) {
                        return Uni.createFrom()
                            .failure(new AthleteFailure(AthleteFailure.Code.VERSION_STALE));
                      }

                      if (current.publicRosterAuthorized() == authorized) {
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

                      if (authorized
                          && (!attestsAdultEligibility || !attestsAuthorizationObtained)) {
                        return Uni.createFrom()
                            .failure(
                                new AthleteFailure(
                                    AthleteFailure.Code.INVALID_PUBLIC_AUTHORIZATION_ATTESTATION));
                      }

                      final String reason;
                      try {
                        reason = AthleteCommandSupport.justification(justification);
                      } catch (IllegalArgumentException exception) {
                        return Uni.createFrom()
                            .failure(new AthleteFailure(AthleteFailure.Code.INVALID_JUSTIFICATION));
                      }
                      Athlete changed =
                          current.changePublicRosterAuthorization(
                              authorized, actorUserId, AthleteCommandSupport.now(clock));
                      BusinessAuditAction action =
                          authorized
                              ? BusinessAuditAction.PUBLIC_ROSTER_AUTHORIZATION_GRANTED
                              : BusinessAuditAction.PUBLIC_ROSTER_AUTHORIZATION_REVOKED;
                      return athletes
                          .update(changed, expectedVersion)
                          .flatMap(updated ->
                              audit
                                  .append(
                                      AthleteCommandSupport.event(
                                          championshipId,
                                          actorUserId,
                                          athleteId,
                                          action,
                                          Set.of("publicRosterAuthorized"),
                                          reason,
                                          AthleteCommandSupport.now(clock)))
                                  .replaceWith(updated));
                    })));
  }
}
