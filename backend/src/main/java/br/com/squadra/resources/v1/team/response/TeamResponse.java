package br.com.squadra.resources.v1.team.response;

import br.com.squadra.domain.team.Team;
import java.time.Instant;
import java.util.UUID;

public record TeamResponse(
    UUID id,
    UUID championshipId,
    UUID categoryId,
    String name,
    Instant createdAt,
    Instant updatedAt,
    long version) {

  public static TeamResponse from(Team team) {
    return new TeamResponse(
        team.id(),
        team.championshipId(),
        team.categoryId(),
        team.name(),
        team.createdAt(),
        team.updatedAt(),
        team.version());
  }
}
