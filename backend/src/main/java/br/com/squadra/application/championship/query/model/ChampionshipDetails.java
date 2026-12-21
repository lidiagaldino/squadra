package br.com.squadra.application.championship.query.model;

import br.com.squadra.domain.championship.Championship;
import br.com.squadra.domain.championship.ChampionshipAccess;
import br.com.squadra.domain.championship.MembershipRole;
import java.util.Objects;
import java.util.Set;

public record ChampionshipDetails(Championship championship, ChampionshipAccess access) {
  public ChampionshipDetails {
    Objects.requireNonNull(championship, "championship is required");
    Objects.requireNonNull(access, "access is required");
  }

  public ChampionshipDetails(Championship championship, MembershipRole membershipRole) {
    this(championship, new ChampionshipAccess(membershipRole, Set.of()));
  }

  public MembershipRole membershipRole() {
    return access.membershipRole();
  }
}
