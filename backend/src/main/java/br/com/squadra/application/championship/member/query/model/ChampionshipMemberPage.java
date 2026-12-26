package br.com.squadra.application.championship.member.query.model;

import java.util.List;

public record ChampionshipMemberPage(List<ChampionshipMemberSummary> items, String nextCursor) {

  public ChampionshipMemberPage {
    items = List.copyOf(items);
  }
}
