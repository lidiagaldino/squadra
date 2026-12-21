package br.com.squadra.application.roster.query.model;

import java.util.List;

public record RosterPage(List<RosterListItem> items, String nextCursor) {

  public RosterPage {
    items = List.copyOf(items);
  }
}
