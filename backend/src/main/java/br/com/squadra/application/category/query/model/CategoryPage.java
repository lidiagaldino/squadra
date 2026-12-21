package br.com.squadra.application.category.query.model;

import br.com.squadra.domain.category.Category;
import java.util.List;

public record CategoryPage(List<Category> items, String nextCursor) {

  public CategoryPage {
    items = List.copyOf(items);
  }
}
