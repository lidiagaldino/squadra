package br.com.squadra.application.athlete.query;

import br.com.squadra.application.athlete.AthleteAuthorization;
import br.com.squadra.application.athlete.AthleteFailure;
import br.com.squadra.application.athlete.port.AthleteRepository;
import br.com.squadra.application.athlete.query.model.AthleteCursor;
import br.com.squadra.application.athlete.query.model.AthletePage;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.domain.athlete.Athlete;
import br.com.squadra.domain.athlete.InvalidAthleteQueryException;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class ListChampionshipAthletes {

  public static final int DEFAULT_PAGE_SIZE = 20;
  public static final int MAX_PAGE_SIZE = 100;

  private final AthleteAuthorization authorization;
  private final AthleteRepository athletes;
  private final ReactiveUnitOfWork unitOfWork;

  @Inject
  public ListChampionshipAthletes(
      AthleteAuthorization authorization,
      AthleteRepository athletes,
      ReactiveUnitOfWork unitOfWork) {
    this.authorization = authorization;
    this.athletes = athletes;
    this.unitOfWork = unitOfWork;
  }

  public Uni<AthletePage> execute(
      UUID championshipId, Integer requestedLimit, String encodedCursor, String rawQuery) {
    return unitOfWork.withSession(() ->
        authorization
            .requireRead(championshipId)
            .flatMap(ignored -> {
              int limit = requestedLimit == null ? DEFAULT_PAGE_SIZE : requestedLimit;
              if (limit < 1 || limit > MAX_PAGE_SIZE) {
                return Uni.createFrom()
                    .failure(new AthleteFailure(AthleteFailure.Code.INVALID_PAGE_SIZE));
              }
              final String canonicalQuery;
              final Optional<AthleteCursor> cursor;
              try {
                canonicalQuery = Athlete.normalizeSearchQuery(rawQuery);
                cursor =
                    Optional.ofNullable(encodedCursor)
                        .map(value -> AthleteCursor.decode(value, championshipId, canonicalQuery));
              } catch (AthleteFailure failure) {
                return Uni.createFrom().failure(failure);
              } catch (InvalidAthleteQueryException exception) {
                return Uni.createFrom()
                    .failure(new AthleteFailure(AthleteFailure.Code.INVALID_QUERY));
              }
              return athletes
                  .list(championshipId, limit + 1, cursor, Optional.ofNullable(canonicalQuery))
                  .map(rows -> page(championshipId, canonicalQuery, rows, limit));
            }));
  }

  private AthletePage page(
      UUID championshipId, String canonicalQuery, List<Athlete> rows, int limit) {
    boolean hasMore = rows.size() > limit;
    List<Athlete> selected = List.copyOf(rows.subList(0, Math.min(limit, rows.size())));
    String nextCursor =
        hasMore
            ? AthleteCursor.encode(
                championshipId,
                canonicalQuery,
                selected.get(selected.size() - 1).canonicalName(),
                selected.get(selected.size() - 1).id())
            : null;
    return new AthletePage(selected, nextCursor);
  }
}
