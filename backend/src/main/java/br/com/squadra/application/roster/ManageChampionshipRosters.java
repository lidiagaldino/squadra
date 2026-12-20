package br.com.squadra.application.roster;

import br.com.squadra.application.access.BusinessAuditEventRepository;
import br.com.squadra.application.athlete.AthleteRepository;
import br.com.squadra.application.athlete.PotentialDuplicateAthleteException;
import br.com.squadra.application.championship.ChampionshipMemberPermissionRepository;
import br.com.squadra.application.championship.ChampionshipMemberRepository;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.MembershipPrecondition;
import br.com.squadra.application.team.TeamRepository;
import br.com.squadra.application.user.CurrentIdentityProvider;
import br.com.squadra.application.user.ReactiveUnitOfWork;
import br.com.squadra.application.user.UserRepository;
import br.com.squadra.domain.access.BusinessAuditAction;
import br.com.squadra.domain.access.BusinessAuditEvent;
import br.com.squadra.domain.athlete.Athlete;
import br.com.squadra.domain.athlete.InvalidAthleteException;
import br.com.squadra.domain.athlete.InvalidAthleteQueryException;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.domain.roster.InvalidTeamRosterMembershipException;
import br.com.squadra.domain.roster.TeamRosterMembership;
import br.com.squadra.domain.team.Team;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@ApplicationScoped
public class ManageChampionshipRosters {

  public static final int DEFAULT_PAGE_SIZE = 20;
  public static final int MAX_PAGE_SIZE = 100;

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ChampionshipMemberRepository members;
  private final ChampionshipMemberPermissionRepository permissions;
  private final AthleteRepository athletes;
  private final TeamRepository teams;
  private final RosterRepository rosters;
  private final BusinessAuditEventRepository audit;
  private final ReactiveUnitOfWork unitOfWork;
  private final Clock clock;

  @Inject
  public ManageChampionshipRosters(
      CurrentIdentityProvider identities,
      UserRepository users,
      ChampionshipMemberRepository members,
      ChampionshipMemberPermissionRepository permissions,
      AthleteRepository athletes,
      TeamRepository teams,
      RosterRepository rosters,
      BusinessAuditEventRepository audit,
      ReactiveUnitOfWork unitOfWork,
      Clock clock) {
    this.identities = identities;
    this.users = users;
    this.members = members;
    this.permissions = permissions;
    this.athletes = athletes;
    this.teams = teams;
    this.rosters = rosters;
    this.audit = audit;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  public Uni<RosterPage> list(
      UUID championshipId,
      UUID categoryId,
      UUID teamId,
      Integer requestedLimit,
      String encodedCursor,
      String rawQuery) {
    return unitOfWork.withSession(() ->
        authorizeRead(championshipId)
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
              return findTeam(championshipId, categoryId, teamId, false)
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
        authorizeRead(championshipId)
            .flatMap(ignored -> find(championshipId, categoryId, teamId, membershipId, false))
            .flatMap(membership ->
                findAthlete(championshipId, membership.athleteId(), false)
                    .map(athlete -> new RosterMembershipDetails(membership, athlete.fullName()))));
  }

  public Uni<TeamRosterMembership> add(
      UUID championshipId,
      UUID categoryId,
      UUID teamId,
      UUID athleteId,
      Integer shirtNumber,
      String justification) {
    return unitOfWork.withTransaction(() ->
        authorizeManage(championshipId)
            .flatMap(actor ->
                findAthlete(championshipId, athleteId, true)
                    .flatMap(athlete ->
                        findTeam(championshipId, categoryId, teamId, true)
                            .flatMap(team ->
                                createAssociation(
                                    team, athlete, shirtNumber, justification, actor)))));
  }

  public Uni<TeamRosterMembership> createAndAdd(
      UUID championshipId,
      UUID categoryId,
      UUID teamId,
      String fullName,
      Integer shirtNumber,
      boolean confirmEquivalentName,
      String justification) {
    return unitOfWork.withTransaction(() ->
        authorizeManage(championshipId)
            .flatMap(actor ->
                findTeam(championshipId, categoryId, teamId, true)
                    .flatMap(team ->
                        createAthleteAndAssociation(
                            team,
                            fullName,
                            shirtNumber,
                            confirmEquivalentName,
                            justification,
                            actor))));
  }

  public Uni<TeamRosterMembership> update(
      UUID championshipId,
      UUID categoryId,
      UUID teamId,
      UUID membershipId,
      String ifMatch,
      boolean shirtNumberSupplied,
      Integer shirtNumber,
      String justification) {
    return unitOfWork.withTransaction(() ->
        authorizeManage(championshipId)
            .flatMap(actor ->
                find(championshipId, categoryId, teamId, membershipId, true)
                    .flatMap(current ->
                        updateAuthorized(
                            current,
                            ifMatch,
                            shirtNumberSupplied,
                            shirtNumber,
                            justification,
                            actor))));
  }

  public Uni<TeamRosterMembership> remove(
      UUID championshipId,
      UUID categoryId,
      UUID teamId,
      UUID membershipId,
      String ifMatch,
      String justification) {
    return unitOfWork.withTransaction(() ->
        authorizeManage(championshipId)
            .flatMap(actor ->
                find(championshipId, categoryId, teamId, membershipId, true)
                    .flatMap(current -> removeAuthorized(current, ifMatch, justification, actor))));
  }

  public Uni<TeamRosterMembership> transfer(
      UUID championshipId,
      UUID categoryId,
      UUID teamId,
      UUID membershipId,
      String ifMatch,
      UUID targetTeamId,
      Integer shirtNumber,
      String justification) {
    return unitOfWork.withTransaction(() ->
        authorizeManage(championshipId)
            .flatMap(actor ->
                find(championshipId, categoryId, teamId, membershipId, true)
                    .flatMap(current ->
                        transferAuthorized(
                            current, ifMatch, targetTeamId, shirtNumber, justification, actor))));
  }

  public Uni<Map<UUID, List<CurrentAthleteAssociation>>> currentAssociations(
      UUID championshipId, List<UUID> athleteIds) {
    return unitOfWork.withSession(() ->
        authorizeRead(championshipId)
            .flatMap(ignored ->
                rosters.currentAssociationsByAthleteIds(championshipId, List.copyOf(athleteIds))));
  }

  private Uni<TeamRosterMembership> createAssociation(
      Team team, Athlete athlete, Integer shirtNumber, String justification, Actor actor) {
    final TeamRosterMembership membership;
    final String reason;
    try {
      membership =
          TeamRosterMembership.associate(
              UUID.randomUUID(),
              team.championshipId(),
              team.categoryId(),
              team.id(),
              athlete.id(),
              shirtNumber,
              now());
      reason = normalizeJustification(justification);
    } catch (InvalidTeamRosterMembershipException exception) {
      return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.INVALID_SHIRT_NUMBER));
    } catch (IllegalArgumentException exception) {
      return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.INVALID_JUSTIFICATION));
    }
    return rosters
        .findActiveByAthleteAndCategory(team.championshipId(), athlete.id(), team.categoryId())
        .flatMap(active -> {
          if (active.isPresent()) {
            return Uni.createFrom()
                .failure(
                    new RosterFailure(RosterFailure.Code.ATHLETE_ALREADY_ASSOCIATED_IN_CATEGORY));
          }
          return rosters
              .insert(membership)
              .chain(() ->
                  audit.append(
                      rosterEvent(
                          team.championshipId(),
                          actor.userId(),
                          membership.id(),
                          BusinessAuditAction.ROSTER_MEMBERSHIP_ADDED,
                          Set.of("athleteId", "categoryId", "teamId", "shirtNumber"),
                          reason)))
              .replaceWith(membership);
        });
  }

  private Uni<TeamRosterMembership> createAthleteAndAssociation(
      Team team,
      String fullName,
      Integer shirtNumber,
      boolean confirmEquivalentName,
      String justification,
      Actor actor) {
    final Athlete athlete;
    final TeamRosterMembership membership;
    final String reason;
    try {
      athlete = Athlete.create(UUID.randomUUID(), team.championshipId(), fullName, now());
      membership =
          TeamRosterMembership.associate(
              UUID.randomUUID(),
              team.championshipId(),
              team.categoryId(),
              team.id(),
              athlete.id(),
              shirtNumber,
              now());
      reason = normalizeJustification(justification);
    } catch (InvalidAthleteException exception) {
      return Uni.createFrom().failure(exception);
    } catch (InvalidTeamRosterMembershipException exception) {
      return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.INVALID_SHIRT_NUMBER));
    } catch (IllegalArgumentException exception) {
      return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.INVALID_JUSTIFICATION));
    }
    return athletes
        .lockCanonicalName(team.championshipId(), athlete.canonicalName())
        .chain(() ->
            athletes.findEquivalentName(
                team.championshipId(), athlete.canonicalName(), Optional.empty()))
        .flatMap(candidates -> {
          if (!confirmEquivalentName && !candidates.isEmpty()) {
            return Uni.createFrom().failure(new PotentialDuplicateAthleteException(candidates));
          }
          return athletes
              .insert(athlete)
              .chain(() ->
                  audit.append(
                      new BusinessAuditEvent(
                          UUID.randomUUID(),
                          team.championshipId(),
                          actor.userId(),
                          athlete.id(),
                          BusinessAuditAction.ATHLETE_CREATED,
                          null,
                          null,
                          reason,
                          now(),
                          Set.of("fullName"))))
              .chain(() -> rosters.insert(membership))
              .chain(() ->
                  audit.append(
                      rosterEvent(
                          team.championshipId(),
                          actor.userId(),
                          membership.id(),
                          BusinessAuditAction.ROSTER_MEMBERSHIP_ADDED,
                          Set.of("athleteId", "categoryId", "teamId", "shirtNumber"),
                          reason)))
              .replaceWith(membership);
        });
  }

  private Uni<TeamRosterMembership> updateAuthorized(
      TeamRosterMembership current,
      String ifMatch,
      boolean shirtNumberSupplied,
      Integer shirtNumber,
      String justification,
      Actor actor) {
    long expectedVersion = MembershipPrecondition.expectedVersion(ifMatch);
    if (current.version() != expectedVersion) {
      return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.VERSION_STALE));
    }
    if (!current.active()) {
      return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.MEMBERSHIP_INACTIVE));
    }
    if (!shirtNumberSupplied || Objects.equals(current.shirtNumber(), shirtNumber)) {
      validateOptionalNoOpJustification(justification);
      return Uni.createFrom().item(current);
    }
    final TeamRosterMembership changed;
    final String reason;
    try {
      changed = current.withShirtNumber(shirtNumber);
      reason = normalizeJustification(justification);
    } catch (InvalidTeamRosterMembershipException exception) {
      return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.INVALID_SHIRT_NUMBER));
    } catch (IllegalArgumentException exception) {
      return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.INVALID_JUSTIFICATION));
    }
    return rosters
        .update(changed, expectedVersion)
        .flatMap(updated ->
            audit
                .append(
                    rosterEvent(
                        current.championshipId(),
                        actor.userId(),
                        current.id(),
                        BusinessAuditAction.ROSTER_MEMBERSHIP_UPDATED,
                        Set.of("shirtNumber"),
                        reason))
                .replaceWith(updated));
  }

  private Uni<TeamRosterMembership> removeAuthorized(
      TeamRosterMembership current, String ifMatch, String justification, Actor actor) {
    long expectedVersion = MembershipPrecondition.expectedVersion(ifMatch);
    if (current.version() != expectedVersion) {
      return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.VERSION_STALE));
    }
    if (!current.active()) {
      return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.MEMBERSHIP_INACTIVE));
    }
    final String reason;
    try {
      reason = normalizeJustification(justification);
    } catch (IllegalArgumentException exception) {
      return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.INVALID_JUSTIFICATION));
    }
    return findAthlete(current.championshipId(), current.athleteId(), true)
        .chain(ignored -> {
          TeamRosterMembership removed = current.remove(now());
          return rosters
              .update(removed, expectedVersion)
              .flatMap(updated ->
                  audit
                      .append(
                          rosterEvent(
                              current.championshipId(),
                              actor.userId(),
                              current.id(),
                              BusinessAuditAction.ROSTER_MEMBERSHIP_REMOVED,
                              Set.of("removedAt"),
                              reason))
                      .replaceWith(updated));
        });
  }

  private Uni<TeamRosterMembership> transferAuthorized(
      TeamRosterMembership current,
      String ifMatch,
      UUID targetTeamId,
      Integer shirtNumber,
      String justification,
      Actor actor) {
    long expectedVersion = MembershipPrecondition.expectedVersion(ifMatch);
    if (current.version() != expectedVersion) {
      return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.VERSION_STALE));
    }
    if (!current.active()) {
      return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.MEMBERSHIP_INACTIVE));
    }
    final String reason;
    try {
      TeamRosterMembership.associate(
          UUID.randomUUID(),
          current.championshipId(),
          current.categoryId(),
          targetTeamId,
          current.athleteId(),
          shirtNumber,
          now());
      reason = normalizeJustification(justification);
    } catch (InvalidTeamRosterMembershipException exception) {
      return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.INVALID_SHIRT_NUMBER));
    } catch (IllegalArgumentException exception) {
      return Uni.createFrom().failure(new RosterFailure(RosterFailure.Code.INVALID_JUSTIFICATION));
    }
    if (current.teamId().equals(targetTeamId)) {
      return Uni.createFrom()
          .failure(new RosterFailure(RosterFailure.Code.INVALID_TRANSFER_TARGET));
    }
    return findAthlete(current.championshipId(), current.athleteId(), true)
        .flatMap(ignored ->
            lockTransferTeams(current, targetTeamId)
                .flatMap(target -> {
                  TeamRosterMembership moved =
                      TeamRosterMembership.associate(
                          UUID.randomUUID(),
                          current.championshipId(),
                          current.categoryId(),
                          target.id(),
                          current.athleteId(),
                          shirtNumber,
                          now());
                  TeamRosterMembership removed = current.remove(now());
                  return rosters
                      .update(removed, expectedVersion)
                      .chain(() -> rosters.insert(moved))
                      .chain(() ->
                          audit.append(
                              rosterEvent(
                                  current.championshipId(),
                                  actor.userId(),
                                  moved.id(),
                                  BusinessAuditAction.ROSTER_MEMBERSHIP_TRANSFERRED,
                                  Set.of("teamId", "shirtNumber"),
                                  reason)))
                      .replaceWith(moved);
                }));
  }

  private Uni<Team> lockTransferTeams(TeamRosterMembership current, UUID targetTeamId) {
    List<UUID> ids = new ArrayList<>(List.of(current.teamId(), targetTeamId));
    ids.sort(Comparator.comparing(UUID::toString));
    UUID firstId = ids.get(0);
    UUID secondId = ids.get(1);
    return findTeam(current.championshipId(), current.categoryId(), firstId, true)
        .chain(ignored -> findTeam(current.championshipId(), current.categoryId(), secondId, true))
        .chain(ignored ->
            findTeam(current.championshipId(), current.categoryId(), targetTeamId, false));
  }

  private Uni<Team> findTeam(UUID championshipId, UUID categoryId, UUID teamId, boolean forUpdate) {
    return teams
        .findByChampionshipCategoryAndId(championshipId, categoryId, teamId, forUpdate)
        .map(optional ->
            optional.orElseThrow(() -> new RosterFailure(RosterFailure.Code.NOT_FOUND)));
  }

  private Uni<Athlete> findAthlete(UUID championshipId, UUID athleteId, boolean forUpdate) {
    return athletes
        .findByChampionshipAndId(championshipId, athleteId, forUpdate)
        .map(optional ->
            optional.orElseThrow(() -> new RosterFailure(RosterFailure.Code.NOT_FOUND)));
  }

  private Uni<TeamRosterMembership> find(
      UUID championshipId, UUID categoryId, UUID teamId, UUID membershipId, boolean forUpdate) {
    return rosters
        .findByScope(championshipId, categoryId, teamId, membershipId, forUpdate)
        .map(optional ->
            optional.orElseThrow(() -> new RosterFailure(RosterFailure.Code.NOT_FOUND)));
  }

  private Uni<Actor> authorizeRead(UUID championshipId) {
    return currentUserId()
        .flatMap(userId ->
            members
                .findByChampionshipAndUser(championshipId, userId)
                .map(optional -> {
                  optional.orElseThrow(ChampionshipNotFoundException::new);
                  return new Actor(userId);
                }));
  }

  private Uni<Actor> authorizeManage(UUID championshipId) {
    return currentUserId()
        .flatMap(userId ->
            members
                .findByChampionshipAndUser(championshipId, userId)
                .map(optional -> optional.orElseThrow(ChampionshipNotFoundException::new))
                .flatMap(member -> {
                  if (member.role() == MembershipRole.OWNER) {
                    return Uni.createFrom().item(new Actor(userId));
                  }
                  return permissions
                      .findForMember(championshipId, userId)
                      .map(grants -> {
                        if (!grants.contains(MembershipPermission.MANAGE_ATHLETES)) {
                          throw new InsufficientChampionshipPermissionException();
                        }
                        return new Actor(userId);
                      });
                }));
  }

  private Uni<UUID> currentUserId() {
    var identity = identities.currentIdentity();
    return users
        .findByIssuerAndSubject(identity.issuer(), identity.subject())
        .map(optional -> optional.orElseThrow(LocalIdentityNotProvisionedException::new))
        .map(user -> user.id());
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

  private BusinessAuditEvent rosterEvent(
      UUID championshipId,
      UUID actorUserId,
      UUID membershipId,
      BusinessAuditAction action,
      Set<String> changedFields,
      String justification) {
    return new BusinessAuditEvent(
        UUID.randomUUID(),
        championshipId,
        actorUserId,
        membershipId,
        action,
        null,
        null,
        justification,
        now(),
        changedFields);
  }

  private void validateOptionalNoOpJustification(String justification) {
    if (justification != null) normalizeJustification(justification);
  }

  private String normalizeJustification(String justification) {
    if (justification == null) throw new IllegalArgumentException("justification is required");
    String normalized = justification.strip();
    if (normalized.isEmpty() || normalized.codePointCount(0, normalized.length()) > 500) {
      throw new IllegalArgumentException("justification is invalid");
    }
    return normalized;
  }

  private java.time.Instant now() {
    return clock.instant().truncatedTo(ChronoUnit.MICROS);
  }

  private record Actor(UUID userId) {}
}
