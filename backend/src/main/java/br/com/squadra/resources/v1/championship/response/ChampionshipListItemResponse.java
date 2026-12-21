package br.com.squadra.resources.v1.championship.response;

import br.com.squadra.application.championship.query.model.ChampionshipListItem;
import java.time.LocalDate;
import java.util.UUID;

public record ChampionshipListItemResponse(
    UUID id,
    String name,
    LocalDate startDate,
    LocalDate endDate,
    String location,
    String status,
    boolean isPublished,
    String membershipRole) {

  public static ChampionshipListItemResponse from(ChampionshipListItem item) {
    return new ChampionshipListItemResponse(
        item.id(),
        item.name(),
        item.startDate(),
        item.endDate(),
        item.location(),
        item.status().name(),
        item.published(),
        item.membershipRole().name());
  }
}
