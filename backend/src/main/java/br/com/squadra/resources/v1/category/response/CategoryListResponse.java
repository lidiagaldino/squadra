package br.com.squadra.resources.v1.category.response;

import br.com.squadra.application.category.query.model.CategoryPage;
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
