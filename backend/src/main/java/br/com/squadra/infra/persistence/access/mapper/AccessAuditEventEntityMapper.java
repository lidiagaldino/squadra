package br.com.squadra.infra.persistence.access.mapper;

import br.com.squadra.domain.access.AccessAuditEvent;
import br.com.squadra.infra.persistence.access.entity.AccessAuditEventEntity;
import java.util.List;
import java.util.Map;

public final class AccessAuditEventEntityMapper {

  private AccessAuditEventEntityMapper() {}

  public static AccessAuditEventEntity toEntity(AccessAuditEvent event) {
    AccessAuditEventEntity entity = new AccessAuditEventEntity();
    entity.id = event.id();
    entity.championshipId = event.championshipId();
    entity.actorUserId = event.actorUserId();
    entity.action = event.action().name();
    entity.targetType = event.targetType().name();
    entity.targetId = event.targetId();
    entity.permissionChanges =
        Map.of(
            "before", permissionNames(event.permissionsBefore()),
            "after", permissionNames(event.permissionsAfter()));
    entity.justification = event.justification();
    entity.occurredAt = event.occurredAt();
    return entity;
  }

  private static List<String> permissionNames(
      java.util.Set<br.com.squadra.domain.championship.MembershipPermission> permissions) {
    return permissions.stream().map(Enum::name).sorted().toList();
  }
}
