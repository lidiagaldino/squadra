package br.com.squadra.application.championship.member.command;

import br.com.squadra.domain.access.AccessAuditAction;
import br.com.squadra.domain.access.AccessAuditEvent;
import br.com.squadra.domain.access.AuditedTargetType;
import br.com.squadra.domain.championship.MembershipPermission;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

final class ChampionshipMemberAuditEvents {

  private ChampionshipMemberAuditEvents() {}

  static List<AccessAuditEvent> permissionChanged(
      UUID championshipId,
      UUID actorUserId,
      UUID targetUserId,
      Set<MembershipPermission> before,
      Set<MembershipPermission> after,
      String justification,
      Instant occurredAt) {
    List<AccessAuditEvent> events = new ArrayList<>();
    after.stream()
        .filter(permission -> !before.contains(permission))
        .sorted()
        .forEach(permission ->
            events.add(
                new AccessAuditEvent(
                    UUID.randomUUID(),
                    championshipId,
                    actorUserId,
                    AccessAuditAction.PERMISSION_GRANTED,
                    AuditedTargetType.MEMBERSHIP,
                    targetUserId,
                    Set.of(),
                    Set.of(permission),
                    justification,
                    occurredAt)));
    before.stream()
        .filter(permission -> !after.contains(permission))
        .sorted()
        .forEach(permission ->
            events.add(
                new AccessAuditEvent(
                    UUID.randomUUID(),
                    championshipId,
                    actorUserId,
                    AccessAuditAction.PERMISSION_REVOKED,
                    AuditedTargetType.MEMBERSHIP,
                    targetUserId,
                    Set.of(permission),
                    Set.of(),
                    justification,
                    occurredAt)));
    return List.copyOf(events);
  }

  static AccessAuditEvent memberRemoved(
      UUID championshipId,
      UUID actorUserId,
      UUID targetUserId,
      Set<MembershipPermission> before,
      String justification,
      Instant occurredAt) {
    return new AccessAuditEvent(
        UUID.randomUUID(),
        championshipId,
        actorUserId,
        AccessAuditAction.MEMBER_REMOVED,
        AuditedTargetType.MEMBERSHIP,
        targetUserId,
        before,
        Set.of(),
        justification,
        occurredAt);
  }
}
