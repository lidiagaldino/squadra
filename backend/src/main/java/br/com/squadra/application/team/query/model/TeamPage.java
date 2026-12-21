package br.com.squadra.application.team.query.model;

import br.com.squadra.domain.team.Team;
import java.util.List;

public record TeamPage(List<Team> items, String nextCursor) {

  public TeamPage {
    items = List.copyOf(items);
  }
}
