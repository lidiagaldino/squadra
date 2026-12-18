package br.com.squadra.infra.persistence.category;

import br.com.squadra.application.category.CategoryCursor;
import br.com.squadra.application.category.CategoryFailure;
import br.com.squadra.application.category.CategoryRepository;
import br.com.squadra.domain.category.Category;
import io.quarkus.hibernate.reactive.panache.Panache;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class PanacheCategoryRepository implements CategoryRepository {

  private static final String UNIQUE_NAME_CONSTRAINT = "uq_categories_championship_canonical_name";

  private final CategoryEntityRepository entities;

  @Inject
  public PanacheCategoryRepository(CategoryEntityRepository entities) {
    this.entities = entities;
  }

  @Override
  public Uni<Void> insert(Category category) {
    return entities
        .persistAndFlush(CategoryEntityMapper.toEntity(category))
        .replaceWithVoid()
        .onFailure()
        .transform(this::mapConstraintFailure);
  }

  @Override
  public Uni<List<Category>> listByChampionship(
      UUID championshipId,
      int fetchLimit,
      Optional<CategoryCursor> cursor,
      Optional<String> canonicalQuery) {
    StringBuilder hql =
        new StringBuilder("from CategoryEntity c where c.championshipId = :championshipId");
    if (canonicalQuery.isPresent()) {
      hql.append(" and locate(:canonicalQuery, c.canonicalName) > 0");
    }
    if (cursor.isPresent()) {
      hql.append(
          " and (c.canonicalName > :cursorName or "
              + "(c.canonicalName = :cursorName and c.id > :cursorId))");
    }
    hql.append(" order by c.canonicalName asc, c.id asc");
    String queryText = hql.toString();
    return Panache.getSession()
        .chain(session -> {
          var query =
              session
                  .createQuery(queryText, CategoryEntity.class)
                  .setParameter("championshipId", championshipId)
                  .setMaxResults(fetchLimit);
          canonicalQuery.ifPresent(value -> query.setParameter("canonicalQuery", value));
          cursor.ifPresent(value -> {
            query.setParameter("cursorName", value.canonicalName());
            query.setParameter("cursorId", value.id());
          });
          return query.getResultList();
        })
        .map(rows -> rows.stream().map(CategoryEntityMapper::toDomain).toList());
  }

  @Override
  public Uni<Optional<Category>> findByChampionshipAndId(UUID championshipId, UUID categoryId) {
    return find(championshipId, categoryId, false);
  }

  @Override
  public Uni<Optional<Category>> findByChampionshipAndIdForUpdate(
      UUID championshipId, UUID categoryId) {
    return find(championshipId, categoryId, true);
  }

  private Uni<Optional<Category>> find(UUID championshipId, UUID categoryId, boolean forUpdate) {
    return Panache.getSession()
        .chain(session -> {
          var query =
              session
                  .createQuery(
                      "from CategoryEntity c where c.championshipId = :championshipId "
                          + "and c.id = :categoryId",
                      CategoryEntity.class)
                  .setParameter("championshipId", championshipId)
                  .setParameter("categoryId", categoryId);
          if (forUpdate) query.setLockMode(LockModeType.PESSIMISTIC_WRITE);
          return query.getSingleResultOrNull();
        })
        .map(entity -> Optional.ofNullable(entity).map(CategoryEntityMapper::toDomain));
  }

  @Override
  public Uni<Category> update(Category category, long expectedVersion) {
    return Panache.getSession()
        .chain(session ->
            session
                .find(CategoryEntity.class, category.id(), LockModeType.PESSIMISTIC_WRITE)
                .onItem()
                .ifNull()
                .failWith(() -> new CategoryFailure(CategoryFailure.Code.NOT_FOUND)))
        .flatMap(entity -> {
          if (!entity.championshipId.equals(category.championshipId())) {
            return Uni.createFrom().failure(new CategoryFailure(CategoryFailure.Code.NOT_FOUND));
          }
          if (entity.version != expectedVersion) {
            return Uni.createFrom()
                .failure(new CategoryFailure(CategoryFailure.Code.VERSION_STALE));
          }
          entity.name = category.name();
          entity.canonicalName = category.canonicalName();
          entity.updatedAt = category.updatedAt();
          return entities
              .flush()
              .map(ignored -> CategoryEntityMapper.toDomain(entity))
              .onFailure()
              .transform(this::mapConstraintFailure);
        });
  }

  @Override
  public Uni<Void> delete(Category category, long expectedVersion) {
    return Panache.getSession()
        .chain(session ->
            session
                .find(CategoryEntity.class, category.id(), LockModeType.PESSIMISTIC_WRITE)
                .onItem()
                .ifNull()
                .failWith(() -> new CategoryFailure(CategoryFailure.Code.NOT_FOUND)))
        .flatMap(entity -> {
          if (!entity.championshipId.equals(category.championshipId())) {
            return Uni.createFrom().failure(new CategoryFailure(CategoryFailure.Code.NOT_FOUND));
          }
          if (entity.version != expectedVersion) {
            return Uni.createFrom()
                .failure(new CategoryFailure(CategoryFailure.Code.VERSION_STALE));
          }
          return Panache.getSession()
              .chain(session -> session.remove(entity).chain(session::flush))
              .onFailure()
              .transform(this::mapConstraintFailure);
        });
  }

  private Throwable mapConstraintFailure(Throwable failure) {
    if (UNIQUE_NAME_CONSTRAINT.equals(CategoryConstraintViolation.constraintName(failure))) {
      return new CategoryFailure(CategoryFailure.Code.NAME_ALREADY_EXISTS);
    }
    if (CategoryConstraintViolation.isForeignKeyViolation(failure)) {
      return new CategoryFailure(CategoryFailure.Code.HAS_DEPENDENCIES);
    }
    return failure;
  }
}
