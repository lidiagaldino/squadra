package br.com.squadra.infra.persistence.category;

import br.com.squadra.domain.category.Category;

public final class CategoryEntityMapper {

  private CategoryEntityMapper() {}

  public static CategoryEntity toEntity(Category category) {
    CategoryEntity entity = new CategoryEntity();
    entity.id = category.id();
    entity.championshipId = category.championshipId();
    entity.name = category.name();
    entity.canonicalName = category.canonicalName();
    entity.createdAt = category.createdAt();
    entity.updatedAt = category.updatedAt();
    entity.version = category.version();
    return entity;
  }

  public static Category toDomain(CategoryEntity entity) {
    return new Category(
        entity.id,
        entity.championshipId,
        entity.name,
        entity.canonicalName,
        entity.createdAt,
        entity.updatedAt,
        entity.version);
  }
}
