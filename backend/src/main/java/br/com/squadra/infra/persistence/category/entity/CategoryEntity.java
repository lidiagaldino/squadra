package br.com.squadra.infra.persistence.category.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "categories")
public class CategoryEntity {

  @Id public UUID id;

  @Column(name = "championship_id", nullable = false)
  public UUID championshipId;

  @Column(nullable = false, length = 255)
  public String name;

  @Column(name = "canonical_name", nullable = false, length = 255)
  public String canonicalName;

  @Column(name = "created_at", nullable = false)
  public Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  public Instant updatedAt;

  @Version
  @Column(nullable = false)
  public long version;
}
