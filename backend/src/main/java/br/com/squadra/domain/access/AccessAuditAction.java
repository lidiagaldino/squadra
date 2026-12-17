package br.com.squadra.domain.access;

public enum AccessAuditAction {
  INVITATION_CREATED(AuditedTargetType.INVITATION, false),
  INVITATION_REPLACED(AuditedTargetType.INVITATION, false),
  INVITATION_ACCEPTED(AuditedTargetType.INVITATION, false),
  INVITATION_DECLINED(AuditedTargetType.INVITATION, false),
  INVITATION_CANCELLED(AuditedTargetType.INVITATION, false),
  PERMISSION_GRANTED(AuditedTargetType.MEMBERSHIP, true),
  PERMISSION_REVOKED(AuditedTargetType.MEMBERSHIP, true),
  MEMBER_REMOVED(AuditedTargetType.MEMBERSHIP, true);

  private final AuditedTargetType targetType;
  private final boolean justificationRequired;

  AccessAuditAction(AuditedTargetType targetType, boolean justificationRequired) {
    this.targetType = targetType;
    this.justificationRequired = justificationRequired;
  }

  public AuditedTargetType targetType() {
    return targetType;
  }

  public boolean justificationRequired() {
    return justificationRequired;
  }
}
