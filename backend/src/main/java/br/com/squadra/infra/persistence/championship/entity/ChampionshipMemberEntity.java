package br.com.squadra.infra.persistence.championship.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "championship_members")
@IdClass(ChampionshipMemberEntity.Key.class)
public class ChampionshipMemberEntity {

  @Id
  @Column(name = "championship_id", nullable = false)
  public UUID championshipId;

  @Id
  @Column(name = "user_id", nullable = false)
  public UUID userId;

  @Column(nullable = false, length = 16)
  public String role;

  @Column(name = "created_at", nullable = false)
  public Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  public Instant updatedAt;

  @Version
  @Column(nullable = false)
  public long version;

  public static class Key implements Serializable {
    public UUID championshipId;
    public UUID userId;

    public Key() {}

    @Override
    public boolean equals(Object other) {
      if (this == other) return true;
      if (!(other instanceof Key key)) return false;
      return Objects.equals(championshipId, key.championshipId)
          && Objects.equals(userId, key.userId);
    }

    @Override
    public int hashCode() {
      return Objects.hash(championshipId, userId);
    }
  }
}
