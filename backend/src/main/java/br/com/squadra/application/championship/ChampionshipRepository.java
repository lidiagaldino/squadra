package br.com.squadra.application.championship;

import br.com.squadra.domain.championship.Championship;
import io.smallrye.mutiny.Uni;

public interface ChampionshipRepository {
  Uni<Void> insert(Championship championship);

  Uni<Long> update(Championship championship, long expectedVersion);
}
