package br.com.squadra.domain.access;

import br.com.squadra.domain.championship.MembershipPermission;
import java.time.Instant;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

public record AccessAuditEvent(
    UUID id,
    UUID championshipId,
    UUID actorUserId,
    AccessAuditAction action,
    AuditedTargetType targetType,
    UUID targetId,
    Set<MembershipPermission> permissionsBefore,
    Set<MembershipPermission> permissionsAfter,
    String justification,
    Instant occurredAt) {

  public AccessAuditEvent {
    Objects.requireNonNull(id, "id is required");
    Objects.requireNonNull(championshipId, "championshipId is required");
    Objects.requireNonNull(actorUserId, "actorUserId is required");
    Objects.requireNonNull(action, "action is required");
    Objects.requireNonNull(targetType, "targetType is required");
    Objects.requireNonNull(targetId, "targetId is required");
    Objects.requireNonNull(permissionsBefore, "permissionsBefore is required");
    Objects.requireNonNull(permissionsAfter, "permissionsAfter is required");
    Objects.requireNonNull(occurredAt, "occurredAt is required");

    if (targetType != action.targetType()) {
      throw new IllegalArgumentException("targetType does not match action");
    }

    permissionsBefore = Set.copyOf(permissionsBefore);
    permissionsAfter = Set.copyOf(permissionsAfter);
    justification = normalizeJustification(justification, action.justificationRequired());

    if (action == AccessAuditAction.PERMISSION_GRANTED
        && (permissionsBefore.contains(MembershipPermission.EDIT_CHAMPIONSHIP)
            || !permissionsAfter.contains(MembershipPermission.EDIT_CHAMPIONSHIP))) {
      throw new IllegalArgumentException("permission grant must add EDIT_CHAMPIONSHIP");
    }
    if (action == AccessAuditAction.PERMISSION_REVOKED
        && (!permissionsBefore.contains(MembershipPermission.EDIT_CHAMPIONSHIP)
            || permissionsAfter.contains(MembershipPermission.EDIT_CHAMPIONSHIP))) {
      throw new IllegalArgumentException("permission revocation must remove EDIT_CHAMPIONSHIP");
    }
    if (action == AccessAuditAction.MEMBER_REMOVED && !permissionsAfter.isEmpty()) {
      throw new IllegalArgumentException("removed membership cannot retain permissions");
    }
    if (action.targetType() == AuditedTargetType.INVITATION
        && (!permissionsBefore.isEmpty() || !permissionsAfter.isEmpty())) {
      throw new IllegalArgumentException("invitation audit events cannot contain permissions");
    }
  }

  private static String normalizeJustification(String value, boolean required) {
    if (value == null) {
      if (required) {
        throw new IllegalArgumentException("justification is required for this action");
      }
      return null;
    }

    String normalized = value.strip();
    if (normalized.isEmpty()) {
      throw new IllegalArgumentException("justification cannot be blank");
    }
    if (normalized.codePointCount(0, normalized.length()) > 500) {
      throw new IllegalArgumentException("justification cannot exceed 500 characters");
    }
    return normalized;
  }
}
