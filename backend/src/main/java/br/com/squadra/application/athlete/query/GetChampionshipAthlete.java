package br.com.squadra.application.athlete.query;

import br.com.squadra.application.athlete.AthleteAuthorization;
import br.com.squadra.application.athlete.AthleteFailure;
import br.com.squadra.application.athlete.port.AthleteRepository;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.domain.athlete.Athlete;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.UUID;

@ApplicationScoped
public class GetChampionshipAthlete {

  private final AthleteAuthorization authorization;
  private final AthleteRepository athletes;
  private final ReactiveUnitOfWork unitOfWork;

  @Inject
  public GetChampionshipAthlete(
      AthleteAuthorization authorization,
      AthleteRepository athletes,
      ReactiveUnitOfWork unitOfWork) {
    this.authorization = authorization;
    this.athletes = athletes;
    this.unitOfWork = unitOfWork;
  }

  public Uni<Athlete> execute(UUID championshipId, UUID athleteId) {
    return unitOfWork.withSession(() ->
        authorization
            .requireRead(championshipId)
            .flatMap(ignored -> athletes.findByChampionshipAndId(championshipId, athleteId, false))
            .map(optional ->
                optional.orElseThrow(() -> new AthleteFailure(AthleteFailure.Code.NOT_FOUND))));
  }
}
