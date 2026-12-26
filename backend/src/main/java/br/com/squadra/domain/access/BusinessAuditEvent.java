package br.com.squadra.domain.access;

import java.time.Instant;
import java.util.Objects;
import java.util.Set;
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
    Instant occurredAt,
    Set<String> changedFields) {

  public BusinessAuditEvent(
      UUID id,
      UUID championshipId,
      UUID actorUserId,
      UUID resourceId,
      BusinessAuditAction action,
      String nameBefore,
      String nameAfter,
      String justification,
      Instant occurredAt) {
    this(
        id,
        championshipId,
        actorUserId,
        resourceId,
        action,
        nameBefore,
        nameAfter,
        justification,
        occurredAt,
        Set.of());
  }

  public BusinessAuditEvent {
    Objects.requireNonNull(id, "id is required");
    Objects.requireNonNull(championshipId, "championshipId is required");
    Objects.requireNonNull(actorUserId, "actorUserId is required");
    Objects.requireNonNull(resourceId, "resourceId is required");
    Objects.requireNonNull(action, "action is required");
    Objects.requireNonNull(occurredAt, "occurredAt is required");
    changedFields = changedFields == null ? Set.of() : Set.copyOf(changedFields);
    if (isFieldBasedAction(action)
        ? nameBefore != null || nameAfter != null || changedFields.isEmpty()
        : (nameBefore == null && nameAfter == null)
            || (isCreated(action) && nameBefore != null)
            || (isDeleted(action) && nameAfter != null)
            || (isUpdated(action)
                && (nameBefore == null || nameAfter == null || nameBefore.equals(nameAfter)))) {
      throw new IllegalArgumentException("business audit event must describe an effective change");
    }
    justification = normalizeJustification(justification);
  }

  public String resourceType() {
    return switch (action) {
      case CATEGORY_CREATED, CATEGORY_UPDATED, CATEGORY_DELETED -> "CATEGORY";
      case TEAM_CREATED, TEAM_UPDATED, TEAM_DELETED -> "TEAM";
      case ATHLETE_CREATED, ATHLETE_UPDATED, ATHLETE_DELETED -> "ATHLETE";
      case ROSTER_MEMBERSHIP_ADDED,
          ROSTER_MEMBERSHIP_UPDATED,
          ROSTER_MEMBERSHIP_REMOVED,
          ROSTER_MEMBERSHIP_TRANSFERRED ->
          "ROSTER_MEMBERSHIP";
      case PUBLIC_ROSTER_AUTHORIZATION_GRANTED, PUBLIC_ROSTER_AUTHORIZATION_REVOKED -> "ATHLETE";
    };
  }

  private static boolean isCreated(BusinessAuditAction action) {
    return action == BusinessAuditAction.CATEGORY_CREATED
        || action == BusinessAuditAction.TEAM_CREATED
        || action == BusinessAuditAction.ATHLETE_CREATED;
  }

  private static boolean isUpdated(BusinessAuditAction action) {
    return action == BusinessAuditAction.CATEGORY_UPDATED
        || action == BusinessAuditAction.TEAM_UPDATED
        || action == BusinessAuditAction.ATHLETE_UPDATED;
  }

  private static boolean isDeleted(BusinessAuditAction action) {
    return action == BusinessAuditAction.CATEGORY_DELETED
        || action == BusinessAuditAction.TEAM_DELETED
        || action == BusinessAuditAction.ATHLETE_DELETED;
  }

  private static boolean isFieldBasedAction(BusinessAuditAction action) {
    return action == BusinessAuditAction.ATHLETE_CREATED
        || action == BusinessAuditAction.ATHLETE_UPDATED
        || action == BusinessAuditAction.ATHLETE_DELETED
        || action == BusinessAuditAction.ROSTER_MEMBERSHIP_ADDED
        || action == BusinessAuditAction.ROSTER_MEMBERSHIP_UPDATED
        || action == BusinessAuditAction.ROSTER_MEMBERSHIP_REMOVED
        || action == BusinessAuditAction.ROSTER_MEMBERSHIP_TRANSFERRED
        || action == BusinessAuditAction.PUBLIC_ROSTER_AUTHORIZATION_GRANTED
        || action == BusinessAuditAction.PUBLIC_ROSTER_AUTHORIZATION_REVOKED;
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
