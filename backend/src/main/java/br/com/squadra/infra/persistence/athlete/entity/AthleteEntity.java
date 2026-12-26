package br.com.squadra.infra.persistence.athlete.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "athletes")
public class AthleteEntity {

  @Id public UUID id;

  @Column(name = "championship_id", nullable = false)
  public UUID championshipId;

  @Column(name = "full_name", nullable = false, length = 255)
  public String fullName;

  @Column(name = "canonical_name", nullable = false, length = 255)
  public String canonicalName;

  @Column(name = "created_at", nullable = false)
  public Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  public Instant updatedAt;

  @Column(name = "public_roster_authorized", nullable = false)
  public boolean publicRosterAuthorized;

  @Column(name = "public_roster_authorization_changed_by")
  public UUID publicRosterAuthorizationChangedBy;

  @Column(name = "public_roster_authorization_changed_at")
  public Instant publicRosterAuthorizationChangedAt;

  @Version
  @Column(nullable = false)
  public long version;
}
