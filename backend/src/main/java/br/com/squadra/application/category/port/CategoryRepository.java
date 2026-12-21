package br.com.squadra.application.category.port;

import br.com.squadra.application.category.query.model.CategoryCursor;
import br.com.squadra.domain.category.Category;
import io.smallrye.mutiny.Uni;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CategoryRepository {

  Uni<Void> insert(Category category);

  Uni<List<Category>> listByChampionship(
      UUID championshipId,
      int fetchLimit,
      Optional<CategoryCursor> cursor,
      Optional<String> canonicalQuery);

  Uni<Optional<Category>> findByChampionshipAndId(UUID championshipId, UUID categoryId);

  Uni<Optional<Category>> findByChampionshipAndIdForUpdate(UUID championshipId, UUID categoryId);

  Uni<Category> update(Category category, long expectedVersion);

  Uni<Void> delete(Category category, long expectedVersion);
}
