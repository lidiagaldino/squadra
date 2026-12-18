package br.com.squadra.domain.access;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public record BusinessAuditEvent(
    UUID id,
    UUID championshipId,
    UUID actorUserId,
    UUID resourceId,
    BusinessAuditAction action,
    String nameBefore,
    String nameAfter,
    String justification,
    Instant occurredAt) {

  public BusinessAuditEvent {
    Objects.requireNonNull(id, "id is required");
    Objects.requireNonNull(championshipId, "championshipId is required");
    Objects.requireNonNull(actorUserId, "actorUserId is required");
    Objects.requireNonNull(resourceId, "resourceId is required");
    Objects.requireNonNull(action, "action is required");
    Objects.requireNonNull(occurredAt, "occurredAt is required");
    if ((nameBefore == null && nameAfter == null)
        || (action == BusinessAuditAction.CATEGORY_CREATED && nameBefore != null)
        || (action == BusinessAuditAction.CATEGORY_DELETED && nameAfter != null)
        || (action == BusinessAuditAction.CATEGORY_UPDATED
            && (nameBefore == null || nameAfter == null || nameBefore.equals(nameAfter)))) {
      throw new IllegalArgumentException("business audit event must describe an effective change");
    }
    justification = normalizeJustification(justification);
  }

  private static String normalizeJustification(String value) {
    if (value == null) {
      throw new IllegalArgumentException("justification is required");
    }
    String normalized = value.strip();
    if (normalized.isEmpty() || normalized.codePointCount(0, normalized.length()) > 500) {
      throw new IllegalArgumentException("justification must contain 1 to 500 characters");
    }
    return normalized;
  }
}
