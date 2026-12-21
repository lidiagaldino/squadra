package br.com.squadra.application.athlete.query.model;

import br.com.squadra.domain.athlete.Athlete;
import java.util.List;

public record AthletePage(List<Athlete> items, String nextCursor) {

  public AthletePage {
    items = List.copyOf(items);
  }
}
