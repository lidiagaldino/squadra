package br.com.squadra.infra.persistence.roster.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "team_roster_memberships")
public class TeamRosterMembershipEntity {

  @Id public UUID id;

  @Column(name = "championship_id", nullable = false)
  public UUID championshipId;

  @Column(name = "category_id", nullable = false)
  public UUID categoryId;

  @Column(name = "team_id", nullable = false)
  public UUID teamId;

  @Column(name = "athlete_id", nullable = false)
  public UUID athleteId;

  @Column(name = "shirt_number")
  public Integer shirtNumber;

  @Column(name = "associated_at", nullable = false)
  public Instant associatedAt;

  @Column(name = "removed_at")
  public Instant removedAt;

  @Version
  @Column(nullable = false)
  public long version;
}
