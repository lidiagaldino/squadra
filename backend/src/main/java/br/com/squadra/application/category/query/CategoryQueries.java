package br.com.squadra.application.category.query;

import br.com.squadra.application.category.CategoryAccess;
import br.com.squadra.application.category.CategoryFailure;
import br.com.squadra.application.category.port.CategoryRepository;
import br.com.squadra.application.category.query.model.CategoryCursor;
import br.com.squadra.application.category.query.model.CategoryPage;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.domain.category.Category;
import br.com.squadra.domain.category.InvalidCategoryQueryException;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class CategoryQueries {

  public static final int DEFAULT_PAGE_SIZE = 20;
  public static final int MAX_PAGE_SIZE = 100;

  private final CategoryAccess access;
  private final CategoryRepository categories;
  private final ReactiveUnitOfWork unitOfWork;

  @Inject
  public CategoryQueries(
      CategoryAccess access, CategoryRepository categories, ReactiveUnitOfWork unitOfWork) {
    this.access = access;
    this.categories = categories;
    this.unitOfWork = unitOfWork;
  }

  public Uni<CategoryPage> list(
      UUID championshipId, Integer requestedLimit, String encodedCursor, String rawQuery) {
    return unitOfWork.withSession(() ->
        access
            .requireRead(championshipId)
            .flatMap(ignored -> {
              int limit = requestedLimit == null ? DEFAULT_PAGE_SIZE : requestedLimit;
              if (limit < 1 || limit > MAX_PAGE_SIZE) {
                return Uni.createFrom()
                    .failure(new CategoryFailure(CategoryFailure.Code.INVALID_PAGE_SIZE));
              }
              final String canonicalQuery;
              final Optional<CategoryCursor> cursor;
              try {
                canonicalQuery = Category.normalizeSearchQuery(rawQuery);
                cursor =
                    Optional.ofNullable(encodedCursor)
                        .map(value -> CategoryCursor.decode(value, championshipId, canonicalQuery));
              } catch (CategoryFailure failure) {
                return Uni.createFrom().failure(failure);
              } catch (InvalidCategoryQueryException exception) {
                return Uni.createFrom()
                    .failure(new CategoryFailure(CategoryFailure.Code.INVALID_QUERY));
              }
              return categories
                  .listByChampionship(
                      championshipId, limit + 1, cursor, Optional.ofNullable(canonicalQuery))
                  .map(rows -> page(championshipId, canonicalQuery, rows, limit));
            }));
  }

  public Uni<Category> get(UUID championshipId, UUID categoryId) {
    return unitOfWork.withSession(() ->
        access
            .requireRead(championshipId)
            .flatMap(ignored ->
                categories
                    .findByChampionshipAndId(championshipId, categoryId)
                    .map(optional ->
                        optional.orElseThrow(
                            () -> new CategoryFailure(CategoryFailure.Code.NOT_FOUND)))));
  }

  private CategoryPage page(
      UUID championshipId, String canonicalQuery, List<Category> rows, int limit) {
    boolean hasMore = rows.size() > limit;
    List<Category> selected = List.copyOf(rows.subList(0, Math.min(limit, rows.size())));
    String nextCursor =
        hasMore
            ? CategoryCursor.encode(
                championshipId,
                canonicalQuery,
                selected.get(selected.size() - 1).canonicalName(),
                selected.get(selected.size() - 1).id())
            : null;
    return new CategoryPage(selected, nextCursor);
  }
}
