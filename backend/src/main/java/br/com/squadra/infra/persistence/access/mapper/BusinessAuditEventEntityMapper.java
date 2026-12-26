package br.com.squadra.infra.persistence.access.mapper;

import br.com.squadra.domain.access.BusinessAuditEvent;
import br.com.squadra.infra.persistence.access.entity.BusinessAuditEventEntity;
import java.util.LinkedHashMap;
import java.util.Map;

public final class BusinessAuditEventEntityMapper {

  private BusinessAuditEventEntityMapper() {}

  public static BusinessAuditEventEntity toEntity(BusinessAuditEvent event) {
    BusinessAuditEventEntity entity = new BusinessAuditEventEntity();
    entity.id = event.id();
    entity.championshipId = event.championshipId();
    entity.actorUserId = event.actorUserId();
    entity.resourceType = event.resourceType();
    entity.resourceId = event.resourceId();
    entity.action = event.action().name();
    if (!event.changedFields().isEmpty()) {
      entity.beforeAfter =
          Map.of("changedFields", event.changedFields().stream().sorted().toList());
    } else {
      Map<String, Object> beforeAfter = new LinkedHashMap<>();
      beforeAfter.put("before", snapshot(event.nameBefore()));
      beforeAfter.put("after", snapshot(event.nameAfter()));
      entity.beforeAfter = beforeAfter;
    }
    entity.justification = event.justification();
    entity.occurredAt = event.occurredAt();
    return entity;
  }

  private static Map<String, String> snapshot(String name) {
    return name == null ? null : Map.of("name", name);
  }
}
