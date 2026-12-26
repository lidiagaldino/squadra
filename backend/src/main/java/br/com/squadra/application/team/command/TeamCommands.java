package br.com.squadra.application.team.command;

import br.com.squadra.application.access.port.BusinessAuditEventRepository;
import br.com.squadra.application.category.port.CategoryRepository;
import br.com.squadra.application.championship.MembershipConcurrency;
import br.com.squadra.application.championship.MembershipVersionPrecondition;
import br.com.squadra.application.team.TeamAccess;
import br.com.squadra.application.team.TeamFailure;
import br.com.squadra.application.team.port.TeamRepository;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.domain.access.BusinessAuditAction;
import br.com.squadra.domain.access.BusinessAuditEvent;
import br.com.squadra.domain.category.Category;
import br.com.squadra.domain.team.InvalidTeamException;
import br.com.squadra.domain.team.Team;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

@ApplicationScoped
public class TeamCommands {

  private final TeamAccess access;
  private final CategoryRepository categories;
  private final TeamRepository teams;
  private final BusinessAuditEventRepository audit;
  private final ReactiveUnitOfWork unitOfWork;
  private final Clock clock;

  @Inject
  public TeamCommands(
      TeamAccess access,
      CategoryRepository categories,
      TeamRepository teams,
      BusinessAuditEventRepository audit,
      ReactiveUnitOfWork unitOfWork,
      Clock clock) {
    this.access = access;
    this.categories = categories;
    this.teams = teams;
    this.audit = audit;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  public Uni<Team> create(
      UUID championshipId, UUID categoryId, String rawName, String justification) {
    return unitOfWork.withTransaction(() ->
        access
            .requireManage(championshipId)
            .flatMap(actorUserId ->
                categories
                    .findByChampionshipAndIdForUpdate(championshipId, categoryId)
                    .map(optional ->
                        optional.orElseThrow(
                            () -> new TeamFailure(TeamFailure.Code.CATEGORY_NOT_FOUND)))
                    .flatMap(category ->
                        createInCategory(
                            championshipId, category, actorUserId, rawName, justification))));
  }

  public Uni<Team> update(
      UUID championshipId,
      UUID categoryId,
      UUID teamId,
      MembershipVersionPrecondition ifMatch,
      boolean nameSupplied,
      String rawName,
      String justification) {
    return unitOfWork.withTransaction(() ->
        access
            .requireManage(championshipId)
            .flatMap(actorUserId ->
                find(championshipId, categoryId, teamId)
                    .flatMap(current ->
                        updateAuthorized(
                            championshipId,
                            teamId,
                            ifMatch,
                            nameSupplied,
                            rawName,
                            justification,
                            actorUserId,
                            current))));
  }

  public Uni<Void> delete(
      UUID championshipId,
      UUID categoryId,
      UUID teamId,
      MembershipVersionPrecondition ifMatch,
      String justification) {
    return unitOfWork.withTransaction(() ->
        access
            .requireManage(championshipId)
            .flatMap(actorUserId ->
                find(championshipId, categoryId, teamId)
                    .flatMap(current ->
                        deleteAuthorized(
                            championshipId,
                            teamId,
                            ifMatch,
                            justification,
                            actorUserId,
                            current))));
  }

  private Uni<Team> createInCategory(
      UUID championshipId,
      Category category,
      UUID actorUserId,
      String rawName,
      String justification) {
    final Team team;
    final String normalizedJustification;
    try {
      team = Team.create(UUID.randomUUID(), championshipId, category.id(), rawName, now());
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
                    actorUserId,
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
      MembershipVersionPrecondition ifMatch,
      boolean nameSupplied,
      String rawName,
      String justification,
      UUID actorUserId,
      Team current) {
    final long expectedVersion;
    try {
      expectedVersion = MembershipConcurrency.expectedVersion(ifMatch);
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
                        actorUserId,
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
      MembershipVersionPrecondition ifMatch,
      String justification,
      UUID actorUserId,
      Team current) {
    final long expectedVersion;
    try {
      expectedVersion = MembershipConcurrency.expectedVersion(ifMatch);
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
                actorUserId,
                teamId,
                BusinessAuditAction.TEAM_DELETED,
                current.name(),
                null,
                normalizedJustification))
        .chain(() -> teams.delete(current, expectedVersion));
  }

  private Uni<Team> find(UUID championshipId, UUID categoryId, UUID teamId) {
    return teams
        .findByChampionshipCategoryAndId(championshipId, categoryId, teamId, true)
        .map(optional -> optional.orElseThrow(() -> new TeamFailure(TeamFailure.Code.NOT_FOUND)));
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

  private Instant now() {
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
}
