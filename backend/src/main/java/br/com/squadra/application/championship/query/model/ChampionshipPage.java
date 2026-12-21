package br.com.squadra.application.championship.query.model;

import java.util.List;

public record ChampionshipPage(List<ChampionshipListItem> items, String nextCursor) {

  public ChampionshipPage {
    items = List.copyOf(items);
  }
}
