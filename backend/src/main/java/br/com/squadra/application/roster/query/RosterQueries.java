package br.com.squadra.application.roster.query;

import br.com.squadra.application.athlete.port.AthleteRepository;
import br.com.squadra.application.roster.RosterAuthorization;
import br.com.squadra.application.roster.RosterFailure;
import br.com.squadra.application.roster.port.RosterRepository;
import br.com.squadra.application.roster.query.model.CurrentAthleteAssociation;
import br.com.squadra.application.roster.query.model.RosterCursor;
import br.com.squadra.application.roster.query.model.RosterListItem;
import br.com.squadra.application.roster.query.model.RosterMembershipDetails;
import br.com.squadra.application.roster.query.model.RosterPage;
import br.com.squadra.application.team.port.TeamRepository;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.domain.athlete.Athlete;
import br.com.squadra.domain.athlete.InvalidAthleteQueryException;
import br.com.squadra.domain.roster.TeamRosterMembership;
import br.com.squadra.domain.team.Team;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class RosterQueries {

  public static final int DEFAULT_PAGE_SIZE = 20;
  public static final int MAX_PAGE_SIZE = 100;

  private final RosterAuthorization authorization;
  private final AthleteRepository athletes;
  private final TeamRepository teams;
  private final RosterRepository rosters;
  private final ReactiveUnitOfWork unitOfWork;

  @Inject
  public RosterQueries(
      RosterAuthorization authorization,
      AthleteRepository athletes,
      TeamRepository teams,
      RosterRepository rosters,
      ReactiveUnitOfWork unitOfWork) {
    this.authorization = authorization;
    this.athletes = athletes;
    this.teams = teams;
    this.rosters = rosters;
    this.unitOfWork = unitOfWork;
  }

  public Uni<RosterPage> list(
      UUID championshipId,
      UUID categoryId,
      UUID teamId,
      Integer requestedLimit,
      String encodedCursor,
      String rawQuery) {
    return unitOfWork.withSession(() ->
        authorization
            .requireRead(championshipId)
            .flatMap(ignored -> {
              int limit = requestedLimit == null ? DEFAULT_PAGE_SIZE : requestedLimit;
              if (limit < 1 || limit > MAX_PAGE_SIZE) {
                return Uni.createFrom()
                    .failure(new RosterFailure(RosterFailure.Code.INVALID_PAGE_SIZE));
              }
              final String canonicalQuery;
              final Optional<RosterCursor> cursor;
              try {
                canonicalQuery = Athlete.normalizeSearchQuery(rawQuery);
                cursor =
                    Optional.ofNullable(encodedCursor)
                        .map(value ->
                            RosterCursor.decode(
                                value, championshipId, categoryId, teamId, canonicalQuery));
              } catch (RosterFailure failure) {
                return Uni.createFrom().failure(failure);
              } catch (InvalidAthleteQueryException exception) {
                return Uni.createFrom()
                    .failure(new RosterFailure(RosterFailure.Code.INVALID_QUERY));
              }
              return findTeam(championshipId, categoryId, teamId)
                  .flatMap(team ->
                      rosters
                          .list(
                              championshipId,
                              categoryId,
                              team.id(),
                              limit + 1,
                              cursor,
                              Optional.ofNullable(canonicalQuery))
                          .map(rows ->
                              page(
                                  championshipId,
                                  categoryId,
                                  teamId,
                                  canonicalQuery,
                                  rows,
                                  limit)));
            }));
  }

  public Uni<RosterMembershipDetails> get(
      UUID championshipId, UUID categoryId, UUID teamId, UUID membershipId) {
    return unitOfWork.withSession(() ->
        authorization
            .requireRead(championshipId)
            .flatMap(ignored -> find(championshipId, categoryId, teamId, membershipId))
            .flatMap(membership ->
                findAthlete(championshipId, membership.athleteId())
                    .map(athlete -> new RosterMembershipDetails(membership, athlete.fullName()))));
  }

  public Uni<Map<UUID, List<CurrentAthleteAssociation>>> currentAssociations(
      UUID championshipId, List<UUID> athleteIds) {
    return unitOfWork.withSession(() ->
        authorization
            .requireRead(championshipId)
            .flatMap(ignored ->
                rosters.currentAssociationsByAthleteIds(championshipId, List.copyOf(athleteIds))));
  }

  private Uni<Team> findTeam(UUID championshipId, UUID categoryId, UUID teamId) {
    return teams
        .findByChampionshipCategoryAndId(championshipId, categoryId, teamId, false)
        .map(optional ->
            optional.orElseThrow(() -> new RosterFailure(RosterFailure.Code.NOT_FOUND)));
  }

  private Uni<Athlete> findAthlete(UUID championshipId, UUID athleteId) {
    return athletes
        .findByChampionshipAndId(championshipId, athleteId, false)
        .map(optional ->
            optional.orElseThrow(() -> new RosterFailure(RosterFailure.Code.NOT_FOUND)));
  }

  private Uni<TeamRosterMembership> find(
      UUID championshipId, UUID categoryId, UUID teamId, UUID membershipId) {
    return rosters
        .findByScope(championshipId, categoryId, teamId, membershipId, false)
        .map(optional ->
            optional.orElseThrow(() -> new RosterFailure(RosterFailure.Code.NOT_FOUND)));
  }

  private RosterPage page(
      UUID championshipId,
      UUID categoryId,
      UUID teamId,
      String canonicalQuery,
      List<RosterListItem> rows,
      int limit) {
    boolean hasMore = rows.size() > limit;
    List<RosterListItem> selected = List.copyOf(rows.subList(0, Math.min(limit, rows.size())));
    String nextCursor =
        hasMore
            ? RosterCursor.encode(
                championshipId,
                categoryId,
                teamId,
                canonicalQuery,
                selected.get(selected.size() - 1).canonicalName(),
                selected.get(selected.size() - 1).membership().id())
            : null;
    return new RosterPage(selected, nextCursor);
  }
}
