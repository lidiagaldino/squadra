package br.com.squadra.infra.persistence.access.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "business_audit_events")
public class BusinessAuditEventEntity {

  @Id public UUID id;

  @Column(name = "championship_id", nullable = false)
  public UUID championshipId;

  @Column(name = "actor_user_id", nullable = false)
  public UUID actorUserId;

  @Column(name = "resource_type", nullable = false, length = 24)
  public String resourceType;

  @Column(name = "resource_id", nullable = false)
  public UUID resourceId;

  @Column(nullable = false, length = 40)
  public String action;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "before_after", nullable = false, columnDefinition = "jsonb")
  public Map<String, Object> beforeAfter;

  @Column(nullable = false, length = 500)
  public String justification;

  @Column(name = "occurred_at", nullable = false)
  public Instant occurredAt;
}
