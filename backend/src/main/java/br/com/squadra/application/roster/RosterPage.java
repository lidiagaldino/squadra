package br.com.squadra.application.roster;

import java.util.List;

public record RosterPage(List<RosterListItem> items, String nextCursor) {

  public RosterPage {
    items = List.copyOf(items);
  }
}
