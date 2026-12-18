package br.com.squadra.application.championship;

import br.com.squadra.application.access.AccessAuditEventRepository;
import br.com.squadra.application.user.CurrentIdentityProvider;
import br.com.squadra.application.user.ReactiveUnitOfWork;
import br.com.squadra.application.user.UserRepository;
import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.domain.championship.MembershipRole;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@ApplicationScoped
public class ManageChampionshipMembers {

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ChampionshipMemberRepository members;
  private final ChampionshipMemberPermissionRepository permissions;
  private final AccessAuditEventRepository audit;
  private final ReactiveUnitOfWork unitOfWork;
  private final Clock clock;

  @Inject
  public ManageChampionshipMembers(
      CurrentIdentityProvider identities,
      UserRepository users,
      ChampionshipMemberRepository members,
      ChampionshipMemberPermissionRepository permissions,
      AccessAuditEventRepository audit,
      ReactiveUnitOfWork unitOfWork,
      Clock clock) {
    this.identities = identities;
    this.users = users;
    this.members = members;
    this.permissions = permissions;
    this.audit = audit;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  public Uni<ChampionshipMemberPage> list(
      UUID championshipId, Integer requestedLimit, String encodedCursor) {
    int limit = requestedLimit == null ? 20 : requestedLimit;
    if (limit < 1 || limit > 100) {
      return Uni.createFrom().failure(new InvalidChampionshipPageSizeException());
    }
    final Optional<ChampionshipCursor> cursor;
    try {
      cursor = Optional.ofNullable(encodedCursor).map(ChampionshipCursor::decode);
    } catch (InvalidChampionshipCursorException exception) {
      return Uni.createFrom().failure(exception);
    }
    return unitOfWork.withSession(() ->
        owner(championshipId, false)
            .flatMap(ignored ->
                members
                    .listByChampionship(championshipId, limit + 1, cursor)
                    .flatMap(rows -> page(championshipId, rows, limit))));
  }

  public Uni<ChampionshipMemberSummary> me(UUID championshipId) {
    return unitOfWork.withSession(() ->
        currentUserId()
            .flatMap(userId ->
                members
                    .findByChampionshipAndUser(championshipId, userId)
                    .map(optional -> optional.orElseThrow(ChampionshipNotFoundException::new))
                    .flatMap(member ->
                        permissions
                            .findForMember(championshipId, userId)
                            .map(grants -> ChampionshipMemberSummary.from(member, grants)))));
  }

  public Uni<ChampionshipMemberSummary> get(UUID championshipId, UUID memberUserId) {
    return unitOfWork.withSession(() ->
        owner(championshipId, false)
            .flatMap(ignored ->
                members
                    .findByChampionshipAndUser(championshipId, memberUserId)
                    .map(optional -> optional.orElseThrow(MembershipNotFoundException::new))
                    .flatMap(member ->
                        permissions
                            .findForMember(championshipId, memberUserId)
                            .map(grants -> ChampionshipMemberSummary.from(member, grants)))));
  }

  public Uni<ChampionshipMemberSummary> updatePermissions(
      UUID championshipId,
      UUID memberUserId,
      String ifMatch,
      Set<MembershipPermission> requestedPermissions,
      String justification) {
    if (requestedPermissions == null || requestedPermissions.stream().anyMatch(Objects::isNull)) {
      return Uni.createFrom().failure(new InvalidMembershipChangeException());
    }
    Set<MembershipPermission> desired = Set.copyOf(requestedPermissions);
    return unitOfWork.withTransaction(() ->
        owner(championshipId, true)
            .flatMap(actor ->
                targetForMutation(championshipId, memberUserId)
                    .flatMap(target -> {
                      long expectedVersion = MembershipPrecondition.expectedVersion(ifMatch);
                      if (target.version() != expectedVersion) {
                        return Uni.createFrom().failure(new MembershipVersionConflictException());
                      }
                      return permissions
                          .findForMember(championshipId, memberUserId)
                          .flatMap(before -> {
                            if (before.equals(desired)) {
                              return Uni.createFrom()
                                  .item(ChampionshipMemberSummary.from(target, before));
                            }
                            String normalizedJustification = normalizeJustification(justification);
                            var occurredAt = clock.instant().truncatedTo(ChronoUnit.MICROS);
                            return permissions
                                .replace(championshipId, memberUserId, desired)
                                .chain(() ->
                                    members.advanceVersion(
                                        championshipId, memberUserId, occurredAt))
                                .flatMap(updated ->
                                    appendPermissionAudit(
                                            championshipId,
                                            actor.userId(),
                                            memberUserId,
                                            before,
                                            desired,
                                            normalizedJustification,
                                            occurredAt)
                                        .replaceWith(
                                            ChampionshipMemberSummary.from(updated, desired)));
                          });
                    })));
  }

  public Uni<Void> remove(
      UUID championshipId, UUID memberUserId, String ifMatch, String justification) {
    return unitOfWork.withTransaction(() ->
        owner(championshipId, true)
            .flatMap(actor ->
                targetForMutation(championshipId, memberUserId)
                    .flatMap(target -> {
                      long expectedVersion = MembershipPrecondition.expectedVersion(ifMatch);
                      if (target.version() != expectedVersion) {
                        return Uni.createFrom().failure(new MembershipVersionConflictException());
                      }
                      String normalizedJustification = normalizeJustification(justification);
                      return permissions
                          .findForMember(championshipId, memberUserId)
                          .flatMap(before -> {
                            var occurredAt = clock.instant().truncatedTo(ChronoUnit.MICROS);
                            return audit
                                .append(
                                    ChampionshipMemberAuditEvents.memberRemoved(
                                        championshipId,
                                        actor.userId(),
                                        memberUserId,
                                        before,
                                        normalizedJustification,
                                        occurredAt))
                                .chain(() -> members.remove(championshipId, memberUserId));
                          });
                    })));
  }

  private Uni<ChampionshipMemberPage> page(
      UUID championshipId, List<ChampionshipMember> rows, int limit) {
    boolean hasMore = rows.size() > limit;
    List<ChampionshipMember> selected = List.copyOf(rows.subList(0, Math.min(limit, rows.size())));
    List<UUID> userIds = selected.stream().map(ChampionshipMember::userId).toList();
    return permissions
        .findForMembers(championshipId, userIds)
        .map(grants -> {
          List<ChampionshipMemberSummary> summaries =
              selected.stream()
                  .map(member ->
                      ChampionshipMemberSummary.from(
                          member, grants.getOrDefault(member.userId(), Set.of())))
                  .toList();
          String nextCursor =
              hasMore
                  ? ChampionshipCursor.encode(
                      selected.get(selected.size() - 1).createdAt(),
                      selected.get(selected.size() - 1).userId())
                  : null;
          return new ChampionshipMemberPage(summaries, nextCursor);
        });
  }

  private Uni<Actor> owner(UUID championshipId, boolean forUpdate) {
    return currentUserId()
        .flatMap(userId -> {
          Uni<Optional<ChampionshipMember>> lookup =
              forUpdate
                  ? members.findByChampionshipAndUserForUpdate(championshipId, userId)
                  : members.findByChampionshipAndUser(championshipId, userId);
          return lookup.map(optional -> {
            ChampionshipMember membership =
                optional.orElseThrow(ChampionshipNotFoundException::new);
            if (membership.role() != MembershipRole.OWNER) {
              throw new InsufficientChampionshipPermissionException();
            }
            return new Actor(userId);
          });
        });
  }

  private Uni<UUID> currentUserId() {
    var identity = identities.currentIdentity();
    return users
        .findByIssuerAndSubject(identity.issuer(), identity.subject())
        .map(optional -> optional.orElseThrow(LocalIdentityNotProvisionedException::new).id());
  }

  private Uni<ChampionshipMember> targetForMutation(UUID championshipId, UUID memberUserId) {
    if (memberUserId == null) {
      return Uni.createFrom().failure(new MembershipNotFoundException());
    }
    return members
        .findByChampionshipAndUserForUpdate(championshipId, memberUserId)
        .map(optional -> optional.orElseThrow(MembershipNotFoundException::new))
        .map(member -> {
          if (member.role() == MembershipRole.OWNER) {
            throw new OwnerMembershipImmutableException();
          }
          return member;
        });
  }

  private String normalizeJustification(String justification) {
    if (justification == null) throw new InvalidMembershipChangeException();
    String normalized = justification.strip();
    if (normalized.isEmpty() || normalized.codePointCount(0, normalized.length()) > 500) {
      throw new InvalidMembershipChangeException();
    }
    return normalized;
  }

  private Uni<Void> appendPermissionAudit(
      UUID championshipId,
      UUID actorUserId,
      UUID memberUserId,
      Set<MembershipPermission> before,
      Set<MembershipPermission> after,
      String justification,
      java.time.Instant occurredAt) {
    Uni<Void> result = Uni.createFrom().voidItem();
    for (var event :
        ChampionshipMemberAuditEvents.permissionChanged(
            championshipId, actorUserId, memberUserId, before, after, justification, occurredAt)) {
      result = result.chain(() -> audit.append(event));
    }
    return result;
  }

  private record Actor(UUID userId) {}
}
