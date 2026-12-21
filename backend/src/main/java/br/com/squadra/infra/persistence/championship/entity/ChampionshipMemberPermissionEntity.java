package br.com.squadra.infra.persistence.championship.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "championship_member_permissions")
@IdClass(ChampionshipMemberPermissionEntity.Key.class)
public class ChampionshipMemberPermissionEntity {

  @Id
  @Column(name = "championship_id", nullable = false)
  public UUID championshipId;

  @Id
  @Column(name = "user_id", nullable = false)
  public UUID userId;

  @Id
  @Column(name = "permission_code", nullable = false, length = 40)
  public String permissionCode;

  public static class Key implements Serializable {

    public UUID championshipId;
    public UUID userId;
    public String permissionCode;

    @Override
    public boolean equals(Object other) {
      if (this == other) return true;
      if (!(other instanceof Key key)) return false;
      return Objects.equals(championshipId, key.championshipId)
          && Objects.equals(userId, key.userId)
          && Objects.equals(permissionCode, key.permissionCode);
    }

    @Override
    public int hashCode() {
      return Objects.hash(championshipId, userId, permissionCode);
    }
  }
}
