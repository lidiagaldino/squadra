package br.com.squadra.application.team.query;

import br.com.squadra.application.category.port.CategoryRepository;
import br.com.squadra.application.team.TeamAccess;
import br.com.squadra.application.team.TeamFailure;
import br.com.squadra.application.team.port.TeamRepository;
import br.com.squadra.application.team.query.model.TeamCursor;
import br.com.squadra.application.team.query.model.TeamPage;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.domain.team.InvalidTeamQueryException;
import br.com.squadra.domain.team.Team;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class TeamQueries {

  public static final int DEFAULT_PAGE_SIZE = 20;
  public static final int MAX_PAGE_SIZE = 100;

  private final TeamAccess access;
  private final CategoryRepository categories;
  private final TeamRepository teams;
  private final ReactiveUnitOfWork unitOfWork;

  @Inject
  public TeamQueries(
      TeamAccess access,
      CategoryRepository categories,
      TeamRepository teams,
      ReactiveUnitOfWork unitOfWork) {
    this.access = access;
    this.categories = categories;
    this.teams = teams;
    this.unitOfWork = unitOfWork;
  }

  public Uni<TeamPage> list(
      UUID championshipId,
      UUID categoryId,
      Integer requestedLimit,
      String encodedCursor,
      String rawQuery) {
    return unitOfWork.withSession(() ->
        access
            .requireRead(championshipId)
            .flatMap(ignored -> {
              int limit = requestedLimit == null ? DEFAULT_PAGE_SIZE : requestedLimit;
              if (limit < 1 || limit > MAX_PAGE_SIZE) {
                return Uni.createFrom()
                    .failure(new TeamFailure(TeamFailure.Code.INVALID_PAGE_SIZE));
              }
              final String canonicalQuery;
              final Optional<UUID> categoryFilter = Optional.ofNullable(categoryId);
              final Optional<TeamCursor> cursor;
              try {
                canonicalQuery = Team.normalizeSearchQuery(rawQuery);
                cursor =
                    Optional.ofNullable(encodedCursor)
                        .map(value ->
                            TeamCursor.decode(value, championshipId, categoryId, canonicalQuery));
              } catch (TeamFailure failure) {
                return Uni.createFrom().failure(failure);
              } catch (InvalidTeamQueryException exception) {
                return Uni.createFrom().failure(new TeamFailure(TeamFailure.Code.INVALID_QUERY));
              }
              Uni<Void> validateCategory =
                  categoryId == null
                      ? Uni.createFrom().voidItem()
                      : categories
                          .findByChampionshipAndId(championshipId, categoryId)
                          .map(optional -> {
                            if (optional.isEmpty()) {
                              throw new TeamFailure(TeamFailure.Code.CATEGORY_NOT_FOUND);
                            }
                            return null;
                          });
              return validateCategory
                  .chain(() ->
                      teams.list(
                          championshipId,
                          categoryFilter,
                          limit + 1,
                          cursor,
                          Optional.ofNullable(canonicalQuery)))
                  .map(rows -> page(championshipId, categoryId, canonicalQuery, rows, limit));
            }));
  }

  public Uni<Team> get(UUID championshipId, UUID categoryId, UUID teamId) {
    return unitOfWork.withSession(() ->
        access
            .requireRead(championshipId)
            .flatMap(ignored -> find(championshipId, categoryId, teamId, false)));
  }

  private Uni<Team> find(UUID championshipId, UUID categoryId, UUID teamId, boolean forUpdate) {
    return teams
        .findByChampionshipCategoryAndId(championshipId, categoryId, teamId, forUpdate)
        .map(optional -> optional.orElseThrow(() -> new TeamFailure(TeamFailure.Code.NOT_FOUND)));
  }

  private TeamPage page(
      UUID championshipId, UUID categoryId, String canonicalQuery, List<Team> rows, int limit) {
    boolean hasMore = rows.size() > limit;
    List<Team> selected = List.copyOf(rows.subList(0, Math.min(limit, rows.size())));
    String nextCursor =
        hasMore
            ? TeamCursor.encode(
                championshipId,
                categoryId,
                canonicalQuery,
                selected.get(selected.size() - 1).canonicalName(),
                selected.get(selected.size() - 1).id())
            : null;
    return new TeamPage(selected, nextCursor);
  }
}
