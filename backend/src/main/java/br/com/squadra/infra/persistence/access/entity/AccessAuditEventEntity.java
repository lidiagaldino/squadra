package br.com.squadra.infra.persistence.access.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "access_audit_events")
public class AccessAuditEventEntity {

  @Id public UUID id;

  @Column(name = "championship_id", nullable = false)
  public UUID championshipId;

  @Column(name = "actor_user_id", nullable = false)
  public UUID actorUserId;

  @Column(nullable = false, length = 40)
  public String action;

  @Column(name = "target_type", nullable = false, length = 16)
  public String targetType;

  @Column(name = "target_id", nullable = false)
  public UUID targetId;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "permission_changes", nullable = false, columnDefinition = "jsonb")
  public Map<String, List<String>> permissionChanges;

  @Column(length = 500)
  public String justification;

  @Column(name = "occurred_at", nullable = false)
  public Instant occurredAt;
}
