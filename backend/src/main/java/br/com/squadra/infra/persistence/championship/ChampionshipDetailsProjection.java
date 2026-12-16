package br.com.squadra.infra.persistence.championship;

import br.com.squadra.application.championship.ChampionshipDetails;
import br.com.squadra.domain.championship.Championship;
import br.com.squadra.domain.championship.ChampionshipStatus;
import br.com.squadra.domain.championship.MembershipRole;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record ChampionshipDetailsProjection(
    UUID id,
    String name,
    String description,
    LocalDate startDate,
    LocalDate endDate,
    String location,
    String timeZone,
    String status,
    boolean published,
    Instant createdAt,
    Instant updatedAt,
    long version,
    String membershipRole) {

  public ChampionshipDetails toDetails() {
    Championship championship =
        new Championship(
            id,
            name,
            description,
            startDate,
            endDate,
            location,
            timeZone,
            ChampionshipStatus.valueOf(status),
            published,
            createdAt,
            updatedAt,
            version);
    return new ChampionshipDetails(championship, MembershipRole.valueOf(membershipRole));
  }
}
