package br.com.squadra.resources.v1;

import br.com.squadra.application.championship.ChampionshipDetails;
import br.com.squadra.domain.championship.Championship;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record ChampionshipDetailsResponse(
    UUID id,
    String name,
    String description,
    LocalDate startDate,
    LocalDate endDate,
    String location,
    String timeZone,
    String status,
    boolean isPublished,
    String membershipRole,
    Instant createdAt,
    Instant updatedAt,
    long version) {

  public static ChampionshipDetailsResponse from(ChampionshipDetails details) {
    Championship championship = details.championship();
    return new ChampionshipDetailsResponse(
        championship.id(),
        championship.name(),
        championship.description(),
        championship.startDate(),
        championship.endDate(),
        championship.location(),
        championship.timeZone(),
        championship.status().name(),
        championship.published(),
        details.membershipRole().name(),
        championship.createdAt(),
        championship.updatedAt(),
        championship.version());
  }
}
