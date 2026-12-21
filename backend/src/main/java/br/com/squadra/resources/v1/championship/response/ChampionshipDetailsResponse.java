package br.com.squadra.resources.v1.championship.response;

import br.com.squadra.application.championship.query.model.ChampionshipDetails;
import br.com.squadra.domain.championship.Championship;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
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
    List<String> effectivePermissions,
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
        details.access().effectivePermissions().stream().map(Enum::name).toList(),
        championship.createdAt(),
        championship.updatedAt(),
        championship.version());
  }
}
