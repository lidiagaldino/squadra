package br.com.squadra.application.championship.member.command;

import br.com.squadra.application.access.port.AccessAuditEventRepository;
import br.com.squadra.application.championship.InvalidMembershipChangeException;
import br.com.squadra.application.championship.MembershipConcurrency;
import br.com.squadra.application.championship.MembershipNotFoundException;
import br.com.squadra.application.championship.MembershipVersionConflictException;
import br.com.squadra.application.championship.MembershipVersionPrecondition;
import br.com.squadra.application.championship.OwnerMembershipImmutableException;
import br.com.squadra.application.championship.member.access.ChampionshipMemberAccess;
import br.com.squadra.application.championship.member.query.model.ChampionshipMemberSummary;
import br.com.squadra.application.championship.port.ChampionshipMemberPermissionRepository;
import br.com.squadra.application.championship.port.ChampionshipMemberRepository;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.domain.championship.ChampionshipMember;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.domain.championship.MembershipRole;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

@ApplicationScoped
public class ChampionshipMemberCommands {

  private final ChampionshipMemberAccess access;
  private final ChampionshipMemberRepository members;
  private final ChampionshipMemberPermissionRepository permissions;
  private final AccessAuditEventRepository audit;
  private final ReactiveUnitOfWork unitOfWork;
  private final Clock clock;

  @Inject
  public ChampionshipMemberCommands(
      ChampionshipMemberAccess access,
      ChampionshipMemberRepository members,
      ChampionshipMemberPermissionRepository permissions,
      AccessAuditEventRepository audit,
      ReactiveUnitOfWork unitOfWork,
      Clock clock) {
    this.access = access;
    this.members = members;
    this.permissions = permissions;
    this.audit = audit;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  public Uni<ChampionshipMemberSummary> updatePermissions(
      UUID championshipId,
      UUID memberUserId,
      MembershipVersionPrecondition ifMatch,
      Set<MembershipPermission> requestedPermissions,
      String justification) {
    if (requestedPermissions == null || requestedPermissions.stream().anyMatch(Objects::isNull)) {
      return Uni.createFrom().failure(new InvalidMembershipChangeException());
    }
    Set<MembershipPermission> desired = Set.copyOf(requestedPermissions);
    return unitOfWork.withTransaction(() ->
        access
            .owner(championshipId, true)
            .flatMap(actorUserId ->
                targetForMutation(championshipId, memberUserId)
                    .flatMap(target -> {
                      long expectedVersion = MembershipConcurrency.expectedVersion(ifMatch);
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
                                            actorUserId,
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
      UUID championshipId,
      UUID memberUserId,
      MembershipVersionPrecondition ifMatch,
      String justification) {
    return unitOfWork.withTransaction(() ->
        access
            .owner(championshipId, true)
            .flatMap(actorUserId ->
                targetForMutation(championshipId, memberUserId)
                    .flatMap(target -> {
                      long expectedVersion = MembershipConcurrency.expectedVersion(ifMatch);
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
                                        actorUserId,
                                        memberUserId,
                                        before,
                                        normalizedJustification,
                                        occurredAt))
                                .chain(() -> members.remove(championshipId, memberUserId));
                          });
                    })));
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
}
