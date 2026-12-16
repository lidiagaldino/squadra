package br.com.squadra.application.championship;

import br.com.squadra.domain.championship.Championship;
import br.com.squadra.domain.championship.MembershipRole;
import java.util.Objects;

public record ChampionshipDetails(Championship championship, MembershipRole membershipRole) {
  public ChampionshipDetails {
    Objects.requireNonNull(championship, "championship is required");
    Objects.requireNonNull(membershipRole, "membershipRole is required");
  }
}
