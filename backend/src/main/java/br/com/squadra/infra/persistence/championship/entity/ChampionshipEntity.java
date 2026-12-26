package br.com.squadra.infra.persistence.championship.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "championships")
public class ChampionshipEntity {

  @Id public UUID id;

  @Column(nullable = false, length = 120)
  public String name;

  @Column(length = 2_000)
  public String description;

  @Column(name = "start_date")
  public LocalDate startDate;

  @Column(name = "end_date")
  public LocalDate endDate;

  @Column(length = 255)
  public String location;

  @Column(name = "time_zone", nullable = false, length = 100)
  public String timeZone;

  @Column(nullable = false, length = 16)
  public String status;

  @Column(name = "is_published", nullable = false)
  public boolean published;

  @Column(name = "created_at", nullable = false)
  public Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  public Instant updatedAt;

  @Version
  @Column(nullable = false)
  public long version;
}
