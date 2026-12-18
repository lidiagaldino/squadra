package br.com.squadra.resources.v1;

import br.com.squadra.application.category.CategoryPage;
import java.util.List;

public record CategoryListResponse(List<CategoryResponse> items, String nextCursor) {

  public CategoryListResponse {
    items = List.copyOf(items);
  }

  public static CategoryListResponse from(CategoryPage page) {
    return new CategoryListResponse(
        page.items().stream().map(CategoryResponse::from).toList(), page.nextCursor());
  }
}
