package br.com.squadra.application.team;

import br.com.squadra.application.access.BusinessAuditEventRepository;
import br.com.squadra.application.category.CategoryRepository;
import br.com.squadra.application.championship.ChampionshipMemberPermissionRepository;
import br.com.squadra.application.championship.ChampionshipMemberRepository;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.MembershipPrecondition;
import br.com.squadra.application.user.CurrentIdentityProvider;
import br.com.squadra.application.user.ReactiveUnitOfWork;
import br.com.squadra.application.user.UserRepository;
import br.com.squadra.domain.access.BusinessAuditAction;
import br.com.squadra.domain.access.BusinessAuditEvent;
import br.com.squadra.domain.category.Category;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.domain.championship.MembershipRole;
import br.com.squadra.domain.team.InvalidTeamException;
import br.com.squadra.domain.team.InvalidTeamQueryException;
import br.com.squadra.domain.team.Team;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class ManageChampionshipTeams {

  public static final int DEFAULT_PAGE_SIZE = 20;
  public static final int MAX_PAGE_SIZE = 100;

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ChampionshipMemberRepository members;
  private final ChampionshipMemberPermissionRepository permissions;
  private final CategoryRepository categories;
  private final TeamRepository teams;
  private final BusinessAuditEventRepository audit;
  private final ReactiveUnitOfWork unitOfWork;
  private final Clock clock;

  @Inject
  public ManageChampionshipTeams(
      CurrentIdentityProvider identities,
      UserRepository users,
      ChampionshipMemberRepository members,
      ChampionshipMemberPermissionRepository permissions,
      CategoryRepository categories,
      TeamRepository teams,
      BusinessAuditEventRepository audit,
      ReactiveUnitOfWork unitOfWork,
      Clock clock) {
    this.identities = identities;
    this.users = users;
    this.members = members;
    this.permissions = permissions;
    this.categories = categories;
    this.teams = teams;
    this.audit = audit;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  public Uni<TeamPage> list(
      UUID championshipId,
      UUID categoryId,
      Integer requestedLimit,
      String encodedCursor,
      String rawQuery) {
    return unitOfWork.withSession(() ->
        authorizeRead(championshipId)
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
        authorizeRead(championshipId)
            .flatMap(ignored -> find(championshipId, categoryId, teamId, false)));
  }

  public Uni<Team> create(
      UUID championshipId, UUID categoryId, String rawName, String justification) {
    return unitOfWork.withTransaction(() ->
        authorizeManage(championshipId)
            .flatMap(actor ->
                categories
                    .findByChampionshipAndIdForUpdate(championshipId, categoryId)
                    .map(optional ->
                        optional.orElseThrow(
                            () -> new TeamFailure(TeamFailure.Code.CATEGORY_NOT_FOUND)))
                    .flatMap(category ->
                        createInCategory(
                            championshipId, category, actor, rawName, justification))));
  }

  public Uni<Team> update(
      UUID championshipId,
      UUID categoryId,
      UUID teamId,
      String ifMatch,
      boolean nameSupplied,
      String rawName,
      String justification) {
    return unitOfWork.withTransaction(() ->
        authorizeManage(championshipId)
            .flatMap(actor ->
                find(championshipId, categoryId, teamId, true)
                    .flatMap(current ->
                        updateAuthorized(
                            championshipId,
                            teamId,
                            ifMatch,
                            nameSupplied,
                            rawName,
                            justification,
                            actor,
                            current))));
  }

  public Uni<Void> delete(
      UUID championshipId, UUID categoryId, UUID teamId, String ifMatch, String justification) {
    return unitOfWork.withTransaction(() ->
        authorizeManage(championshipId)
            .flatMap(actor ->
                find(championshipId, categoryId, teamId, true)
                    .flatMap(current ->
                        deleteAuthorized(
                            championshipId, teamId, ifMatch, justification, actor, current))));
  }

  private Uni<Team> createInCategory(
      UUID championshipId, Category category, Actor actor, String rawName, String justification) {
    final Team team;
    final String normalizedJustification;
    try {
      var now = now();
      team = Team.create(UUID.randomUUID(), championshipId, category.id(), rawName, now);
      normalizedJustification = normalizeJustification(justification);
    } catch (InvalidTeamException exception) {
      return Uni.createFrom().failure(exception);
    } catch (IllegalArgumentException exception) {
      return Uni.createFrom().failure(new TeamFailure(TeamFailure.Code.INVALID_JUSTIFICATION));
    }
    return teams
        .insert(team)
        .chain(() ->
            audit.append(
                event(
                    championshipId,
                    actor.userId(),
                    team.id(),
                    BusinessAuditAction.TEAM_CREATED,
                    null,
                    team.name(),
                    normalizedJustification)))
        .replaceWith(team);
  }

  private Uni<Team> updateAuthorized(
      UUID championshipId,
      UUID teamId,
      String ifMatch,
      boolean nameSupplied,
      String rawName,
      String justification,
      Actor actor,
      Team current) {
    final long expectedVersion;
    try {
      expectedVersion = MembershipPrecondition.expectedVersion(ifMatch);
    } catch (RuntimeException exception) {
      return Uni.createFrom().failure(exception);
    }
    if (current.version() != expectedVersion) {
      return Uni.createFrom().failure(new TeamFailure(TeamFailure.Code.VERSION_STALE));
    }
    if (!nameSupplied) return Uni.createFrom().item(current);
    final Team renamed;
    try {
      renamed = current.rename(rawName, now());
    } catch (InvalidTeamException exception) {
      return Uni.createFrom().failure(exception);
    }
    if (current.name().equals(renamed.name())) return Uni.createFrom().item(current);
    final String normalizedJustification;
    try {
      normalizedJustification = normalizeJustification(justification);
    } catch (IllegalArgumentException exception) {
      return Uni.createFrom().failure(new TeamFailure(TeamFailure.Code.INVALID_JUSTIFICATION));
    }
    return teams
        .update(renamed, expectedVersion)
        .flatMap(updated ->
            audit
                .append(
                    event(
                        championshipId,
                        actor.userId(),
                        teamId,
                        BusinessAuditAction.TEAM_UPDATED,
                        current.name(),
                        updated.name(),
                        normalizedJustification))
                .replaceWith(updated));
  }

  private Uni<Void> deleteAuthorized(
      UUID championshipId,
      UUID teamId,
      String ifMatch,
      String justification,
      Actor actor,
      Team current) {
    final long expectedVersion;
    try {
      expectedVersion = MembershipPrecondition.expectedVersion(ifMatch);
    } catch (RuntimeException exception) {
      return Uni.createFrom().failure(exception);
    }
    if (current.version() != expectedVersion) {
      return Uni.createFrom().failure(new TeamFailure(TeamFailure.Code.VERSION_STALE));
    }
    final String normalizedJustification;
    try {
      normalizedJustification = normalizeJustification(justification);
    } catch (IllegalArgumentException exception) {
      return Uni.createFrom().failure(new TeamFailure(TeamFailure.Code.INVALID_JUSTIFICATION));
    }
    return audit
        .append(
            event(
                championshipId,
                actor.userId(),
                teamId,
                BusinessAuditAction.TEAM_DELETED,
                current.name(),
                null,
                normalizedJustification))
        .chain(() -> teams.delete(current, expectedVersion));
  }

  private Uni<Team> find(UUID championshipId, UUID categoryId, UUID teamId, boolean forUpdate) {
    return teams
        .findByChampionshipCategoryAndId(championshipId, categoryId, teamId, forUpdate)
        .map(optional -> optional.orElseThrow(() -> new TeamFailure(TeamFailure.Code.NOT_FOUND)));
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
                        if (!grants.contains(MembershipPermission.MANAGE_TEAMS)) {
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

  private BusinessAuditEvent event(
      UUID championshipId,
      UUID actorUserId,
      UUID teamId,
      BusinessAuditAction action,
      String before,
      String after,
      String justification) {
    return new BusinessAuditEvent(
        UUID.randomUUID(),
        championshipId,
        actorUserId,
        teamId,
        action,
        before,
        after,
        justification,
        now());
  }

  private java.time.Instant now() {
    return clock.instant().truncatedTo(ChronoUnit.MICROS);
  }

  private String normalizeJustification(String justification) {
    if (justification == null) throw new IllegalArgumentException("justification is required");
    String normalized = justification.strip();
    if (normalized.isEmpty() || normalized.codePointCount(0, normalized.length()) > 500) {
      throw new IllegalArgumentException("justification is invalid");
    }
    return normalized;
  }

  private record Actor(UUID userId) {}
}
