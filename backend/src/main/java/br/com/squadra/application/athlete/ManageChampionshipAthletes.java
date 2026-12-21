package br.com.squadra.application.athlete;

import br.com.squadra.application.access.BusinessAuditEventRepository;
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
import br.com.squadra.domain.athlete.Athlete;
import br.com.squadra.domain.athlete.InvalidAthleteException;
import br.com.squadra.domain.athlete.InvalidAthleteQueryException;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.domain.championship.MembershipRole;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@ApplicationScoped
public class ManageChampionshipAthletes {

  public static final int DEFAULT_PAGE_SIZE = 20;
  public static final int MAX_PAGE_SIZE = 100;

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ChampionshipMemberRepository members;
  private final ChampionshipMemberPermissionRepository permissions;
  private final AthleteRepository athletes;
  private final BusinessAuditEventRepository audit;
  private final ReactiveUnitOfWork unitOfWork;
  private final Clock clock;

  @Inject
  public ManageChampionshipAthletes(
      CurrentIdentityProvider identities,
      UserRepository users,
      ChampionshipMemberRepository members,
      ChampionshipMemberPermissionRepository permissions,
      AthleteRepository athletes,
      BusinessAuditEventRepository audit,
      ReactiveUnitOfWork unitOfWork,
      Clock clock) {
    this.identities = identities;
    this.users = users;
    this.members = members;
    this.permissions = permissions;
    this.athletes = athletes;
    this.audit = audit;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  public Uni<AthletePage> list(
      UUID championshipId, Integer requestedLimit, String encodedCursor, String rawQuery) {
    return unitOfWork.withSession(() ->
        authorizeRead(championshipId)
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

  public Uni<Athlete> get(UUID championshipId, UUID athleteId) {
    return unitOfWork.withSession(() ->
        authorizeRead(championshipId).flatMap(ignored -> find(championshipId, athleteId, false)));
  }

  public Uni<Athlete> create(
      UUID championshipId,
      String rawFullName,
      boolean confirmEquivalentName,
      String justification) {
    return unitOfWork.withTransaction(() ->
        authorizeManage(championshipId)
            .flatMap(actor -> {
              final Athlete athlete;
              final String reason;
              try {
                athlete = Athlete.create(UUID.randomUUID(), championshipId, rawFullName, now());
              } catch (InvalidAthleteException exception) {
                return Uni.createFrom().failure(exception);
              }
              try {
                reason = normalizeJustification(justification);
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
                                athleteEvent(
                                    championshipId,
                                    actor.userId(),
                                    athlete.id(),
                                    BusinessAuditAction.ATHLETE_CREATED,
                                    Set.of("fullName"),
                                    reason)))
                        .replaceWith(athlete);
                  });
            }));
  }

  public Uni<Athlete> update(
      UUID championshipId,
      UUID athleteId,
      String ifMatch,
      String rawFullName,
      boolean confirmEquivalentName,
      String justification) {
    return unitOfWork.withTransaction(() ->
        authorizeManage(championshipId)
            .flatMap(actor ->
                find(championshipId, athleteId, true)
                    .flatMap(current -> {
                      final long expectedVersion;
                      try {
                        expectedVersion = MembershipPrecondition.expectedVersion(ifMatch);
                      } catch (RuntimeException exception) {
                        return Uni.createFrom().failure(exception);
                      }
                      if (current.version() != expectedVersion) {
                        return Uni.createFrom()
                            .failure(new AthleteFailure(AthleteFailure.Code.VERSION_STALE));
                      }
                      final Athlete renamed;
                      try {
                        renamed = current.rename(rawFullName, now());
                      } catch (InvalidAthleteException exception) {
                        return Uni.createFrom().failure(exception);
                      }
                      if (current.fullName().equals(renamed.fullName())) {
                        if (justification != null) {
                          try {
                            normalizeJustification(justification);
                          } catch (IllegalArgumentException exception) {
                            return Uni.createFrom()
                                .failure(
                                    new AthleteFailure(AthleteFailure.Code.INVALID_JUSTIFICATION));
                          }
                        }
                        return Uni.createFrom().item(current);
                      }
                      final String reason;
                      try {
                        reason = normalizeJustification(justification);
                      } catch (IllegalArgumentException exception) {
                        return Uni.createFrom()
                            .failure(new AthleteFailure(AthleteFailure.Code.INVALID_JUSTIFICATION));
                      }
                      return athletes
                          .lockCanonicalName(championshipId, renamed.canonicalName())
                          .chain(() ->
                              athletes.findEquivalentName(
                                  championshipId, renamed.canonicalName(), Optional.of(athleteId)))
                          .flatMap(candidates -> {
                            if (!confirmEquivalentName && !candidates.isEmpty()) {
                              return Uni.createFrom()
                                  .failure(new PotentialDuplicateAthleteException(candidates));
                            }
                            return athletes
                                .update(renamed, expectedVersion)
                                .flatMap(updated ->
                                    audit
                                        .append(
                                            athleteEvent(
                                                championshipId,
                                                actor.userId(),
                                                athleteId,
                                                BusinessAuditAction.ATHLETE_UPDATED,
                                                Set.of("fullName"),
                                                reason))
                                        .replaceWith(updated));
                          });
                    })));
  }

  public Uni<Void> delete(
      UUID championshipId, UUID athleteId, String ifMatch, String justification) {
    return unitOfWork.withTransaction(() ->
        authorizeManage(championshipId)
            .flatMap(actor ->
                find(championshipId, athleteId, true)
                    .flatMap(current -> {
                      final long expectedVersion;
                      final String reason;
                      try {
                        expectedVersion = MembershipPrecondition.expectedVersion(ifMatch);
                      } catch (RuntimeException exception) {
                        return Uni.createFrom().failure(exception);
                      }
                      if (current.version() != expectedVersion) {
                        return Uni.createFrom()
                            .failure(new AthleteFailure(AthleteFailure.Code.VERSION_STALE));
                      }
                      try {
                        reason = normalizeJustification(justification);
                      } catch (IllegalArgumentException exception) {
                        return Uni.createFrom()
                            .failure(new AthleteFailure(AthleteFailure.Code.INVALID_JUSTIFICATION));
                      }
                      return athletes
                          .delete(current, expectedVersion)
                          .chain(() ->
                              audit.append(
                                  athleteEvent(
                                      championshipId,
                                      actor.userId(),
                                      athleteId,
                                      BusinessAuditAction.ATHLETE_DELETED,
                                      Set.of("registration"),
                                      reason)));
                    })));
  }

  private Uni<Athlete> find(UUID championshipId, UUID athleteId, boolean forUpdate) {
    return athletes
        .findByChampionshipAndId(championshipId, athleteId, forUpdate)
        .map(optional ->
            optional.orElseThrow(() -> new AthleteFailure(AthleteFailure.Code.NOT_FOUND)));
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

  public Uni<Athlete> updatePublicRosterAuthorization(
      UUID championshipId,
      UUID athleteId,
      String ifMatch,
      boolean authorized,
      boolean attestsAdultEligibility,
      boolean attestsAuthorizationObtained,
      String justification) {
    return unitOfWork.withTransaction(() ->
        authorizeManage(championshipId)
            .flatMap(actor ->
                find(championshipId, athleteId, true)
                    .flatMap(current -> {
                      final long expectedVersion;
                      try {
                        expectedVersion = MembershipPrecondition.expectedVersion(ifMatch);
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
                            normalizeJustification(justification);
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
                        reason = normalizeJustification(justification);
                      } catch (IllegalArgumentException exception) {
                        return Uni.createFrom()
                            .failure(new AthleteFailure(AthleteFailure.Code.INVALID_JUSTIFICATION));
                      }
                      Athlete changed =
                          current.changePublicRosterAuthorization(
                              authorized, actor.userId(), now());
                      BusinessAuditAction action =
                          authorized
                              ? BusinessAuditAction.PUBLIC_ROSTER_AUTHORIZATION_GRANTED
                              : BusinessAuditAction.PUBLIC_ROSTER_AUTHORIZATION_REVOKED;
                      return athletes
                          .update(changed, expectedVersion)
                          .flatMap(updated ->
                              audit
                                  .append(
                                      athleteEvent(
                                          championshipId,
                                          actor.userId(),
                                          athleteId,
                                          action,
                                          Set.of("publicRosterAuthorized"),
                                          reason))
                                  .replaceWith(updated));
                    })));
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

  private BusinessAuditEvent athleteEvent(
      UUID championshipId,
      UUID actorUserId,
      UUID athleteId,
      BusinessAuditAction action,
      Set<String> changedFields,
      String justification) {
    return new BusinessAuditEvent(
        UUID.randomUUID(),
        championshipId,
        actorUserId,
        athleteId,
        action,
        null,
        null,
        justification,
        now(),
        changedFields);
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
