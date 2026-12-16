package br.com.squadra.application.championship;

import br.com.squadra.domain.championship.ChampionshipMember;
import io.smallrye.mutiny.Uni;

public interface ChampionshipMemberRepository {
  Uni<Void> insert(ChampionshipMember member);
}
