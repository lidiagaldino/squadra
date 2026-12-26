package br.com.squadra.application.athlete.command;

import br.com.squadra.application.access.port.BusinessAuditEventRepository;
import br.com.squadra.application.athlete.AthleteAuthorization;
import br.com.squadra.application.athlete.AthleteFailure;
import br.com.squadra.application.athlete.PotentialDuplicateAthleteException;
import br.com.squadra.application.athlete.port.AthleteRepository;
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
public class RegisterAthlete {

  private final AthleteAuthorization authorization;
  private final AthleteRepository athletes;
  private final BusinessAuditEventRepository audit;
  private final ReactiveUnitOfWork unitOfWork;
  private final Clock clock;

  @Inject
  public RegisterAthlete(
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
      String rawFullName,
      boolean confirmEquivalentName,
      String justification) {
    return unitOfWork.withTransaction(() ->
        authorization
            .requireManage(championshipId)
            .flatMap(actorUserId -> {
              final Athlete athlete;
              final String reason;
              try {
                athlete =
                    Athlete.create(
                        UUID.randomUUID(),
                        championshipId,
                        rawFullName,
                        AthleteCommandSupport.now(clock));
              } catch (InvalidAthleteException exception) {
                return Uni.createFrom().failure(exception);
              }
              try {
                reason = AthleteCommandSupport.justification(justification);
              } catch (IllegalArgumentException exception) {
                return Uni.createFrom()
                    .failure(new AthleteFailure(AthleteFailure.Code.INVALID_JUSTIFICATION));
              }
              return athletes
                  .lockCanonicalName(championshipId, athlete.canonicalName())
                  .chain(() ->
                      athletes.findEquivalentName(
                          championshipId, athlete.canonicalName(), Optional.empty()))
                  .flatMap(candidates -> {
                    if (!confirmEquivalentName && !candidates.isEmpty()) {
                      return Uni.createFrom()
                          .failure(new PotentialDuplicateAthleteException(candidates));
                    }
                    return athletes
                        .insert(athlete)
                        .chain(() ->
                            audit.append(
                                AthleteCommandSupport.event(
                                    championshipId,
                                    actorUserId,
                                    athlete.id(),
                                    BusinessAuditAction.ATHLETE_CREATED,
                                    Set.of("fullName"),
                                    reason,
                                    AthleteCommandSupport.now(clock))))
                        .replaceWith(athlete);
                  });
            }));
  }
}
