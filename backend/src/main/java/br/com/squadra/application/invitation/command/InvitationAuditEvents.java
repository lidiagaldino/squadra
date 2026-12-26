package br.com.squadra.application.invitation.command;

import br.com.squadra.domain.access.AccessAuditAction;
import br.com.squadra.domain.access.AccessAuditEvent;
import br.com.squadra.domain.access.AuditedTargetType;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;

final class InvitationAuditEvents {

  private InvitationAuditEvents() {}

  static AccessAuditEvent lifecycle(
      UUID championshipId,
      UUID actorUserId,
      UUID invitationId,
      AccessAuditAction action,
      Instant at) {
    return new AccessAuditEvent(
        UUID.randomUUID(),
        championshipId,
        actorUserId,
        action,
        AuditedTargetType.INVITATION,
        invitationId,
        Set.of(),
        Set.of(),
        null,
        at);
  }
}
