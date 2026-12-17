package br.com.squadra.domain.championship;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public record ChampionshipMember(
    UUID championshipId,
    UUID userId,
    MembershipRole role,
    Instant createdAt,
    Instant updatedAt,
    long version) {

  public ChampionshipMember {
    Objects.requireNonNull(championshipId, "championshipId is required");
    Objects.requireNonNull(userId, "userId is required");
    Objects.requireNonNull(role, "role is required");
    Objects.requireNonNull(createdAt, "createdAt is required");
    Objects.requireNonNull(updatedAt, "updatedAt is required");
    if (updatedAt.isBefore(createdAt)) {
      throw new IllegalArgumentException("updatedAt cannot precede createdAt");
    }
    if (version < 0) {
      throw new IllegalArgumentException("version cannot be negative");
    }
  }
}
