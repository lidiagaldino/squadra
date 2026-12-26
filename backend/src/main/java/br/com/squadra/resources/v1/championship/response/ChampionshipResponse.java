package br.com.squadra.resources.v1.championship.response;

import br.com.squadra.domain.championship.Championship;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record ChampionshipResponse(
    UUID id,
    String name,
    String description,
    LocalDate startDate,
    LocalDate endDate,
    String location,
    String timeZone,
    String status,
    boolean isPublished,
    Instant createdAt,
    Instant updatedAt) {

  public static ChampionshipResponse from(Championship championship) {
    return new ChampionshipResponse(
        championship.id(),
        championship.name(),
        championship.description(),
        championship.startDate(),
        championship.endDate(),
        championship.location(),
        championship.timeZone(),
        championship.status().name(),
        championship.published(),
        championship.createdAt(),
        championship.updatedAt());
  }
}
