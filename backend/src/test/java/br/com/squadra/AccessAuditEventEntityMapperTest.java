package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;

import br.com.squadra.domain.access.AccessAuditAction;
import br.com.squadra.domain.access.AccessAuditEvent;
import br.com.squadra.domain.access.AuditedTargetType;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.infra.persistence.access.mapper.AccessAuditEventEntityMapper;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AccessAuditEventEntityMapperTest {

  @Test
  void mapsStablePermissionChangesWithoutProfileData() {
    var event =
        new AccessAuditEvent(
            UUID.randomUUID(),
            UUID.randomUUID(),
            UUID.randomUUID(),
            AccessAuditAction.PERMISSION_GRANTED,
            AuditedTargetType.MEMBERSHIP,
            UUID.randomUUID(),
            Set.of(),
            Set.of(MembershipPermission.EDIT_CHAMPIONSHIP),
            "Owner approval",
            Instant.parse("2026-12-16T12:00:00Z"));

    var entity = AccessAuditEventEntityMapper.toEntity(event);

    assertEquals(event.id(), entity.id);
    assertEquals(event.championshipId(), entity.championshipId);
    assertEquals(event.actorUserId(), entity.actorUserId);
    assertEquals("PERMISSION_GRANTED", entity.action);
    assertEquals("MEMBERSHIP", entity.targetType);
    assertEquals(event.targetId(), entity.targetId);
    assertEquals(java.util.List.of(), entity.permissionChanges.get("before"));
    assertEquals(java.util.List.of("EDIT_CHAMPIONSHIP"), entity.permissionChanges.get("after"));
    assertEquals("Owner approval", entity.justification);
    assertEquals(event.occurredAt(), entity.occurredAt);
  }
}
