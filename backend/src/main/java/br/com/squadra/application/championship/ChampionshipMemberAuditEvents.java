package br.com.squadra.application.championship;

import br.com.squadra.domain.access.AccessAuditAction;
import br.com.squadra.domain.access.AccessAuditEvent;
import br.com.squadra.domain.access.AuditedTargetType;
import br.com.squadra.domain.championship.MembershipPermission;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;

final class ChampionshipMemberAuditEvents {

  private ChampionshipMemberAuditEvents() {}

  static AccessAuditEvent permissionChanged(
      UUID championshipId,
      UUID actorUserId,
      UUID targetUserId,
      Set<MembershipPermission> before,
      Set<MembershipPermission> after,
      String justification,
      Instant occurredAt) {
    var action =
        after.contains(MembershipPermission.EDIT_CHAMPIONSHIP)
            ? AccessAuditAction.PERMISSION_GRANTED
            : AccessAuditAction.PERMISSION_REVOKED;
    return new AccessAuditEvent(
        UUID.randomUUID(),
        championshipId,
        actorUserId,
        action,
        AuditedTargetType.MEMBERSHIP,
        targetUserId,
        before,
        after,
        justification,
        occurredAt);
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
