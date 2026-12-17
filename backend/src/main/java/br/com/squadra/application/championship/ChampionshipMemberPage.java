package br.com.squadra.application.championship;

import java.util.List;

public record ChampionshipMemberPage(List<ChampionshipMemberSummary> items, String nextCursor) {

  public ChampionshipMemberPage {
    items = List.copyOf(items);
  }
}
