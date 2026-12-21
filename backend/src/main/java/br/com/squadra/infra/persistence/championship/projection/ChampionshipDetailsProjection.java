package br.com.squadra.infra.persistence.championship.projection;

import br.com.squadra.application.championship.query.model.ChampionshipDetails;
import br.com.squadra.domain.championship.Championship;
import br.com.squadra.domain.championship.ChampionshipAccess;
import br.com.squadra.domain.championship.ChampionshipStatus;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.domain.championship.MembershipRole;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Set;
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
    String membershipRole,
    String permissionCode) {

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
    Set<MembershipPermission> permissions =
        permissionCode == null ? Set.of() : Set.of(MembershipPermission.valueOf(permissionCode));
    return new ChampionshipDetails(
        championship, new ChampionshipAccess(MembershipRole.valueOf(membershipRole), permissions));
  }
}
