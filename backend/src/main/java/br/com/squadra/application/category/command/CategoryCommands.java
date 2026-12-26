package br.com.squadra.application.category.command;

import br.com.squadra.application.access.port.BusinessAuditEventRepository;
import br.com.squadra.application.category.CategoryAccess;
import br.com.squadra.application.category.CategoryFailure;
import br.com.squadra.application.category.port.CategoryRepository;
import br.com.squadra.application.championship.MembershipConcurrency;
import br.com.squadra.application.championship.MembershipVersionPrecondition;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.domain.access.BusinessAuditAction;
import br.com.squadra.domain.access.BusinessAuditEvent;
import br.com.squadra.domain.category.Category;
import br.com.squadra.domain.category.InvalidCategoryException;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

@ApplicationScoped
public class CategoryCommands {

  private final CategoryAccess access;
  private final CategoryRepository categories;
  private final BusinessAuditEventRepository audit;
  private final ReactiveUnitOfWork unitOfWork;
  private final Clock clock;

  @Inject
  public CategoryCommands(
      CategoryAccess access,
      CategoryRepository categories,
      BusinessAuditEventRepository audit,
      ReactiveUnitOfWork unitOfWork,
      Clock clock) {
    this.access = access;
    this.categories = categories;
    this.audit = audit;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  public Uni<Category> create(UUID championshipId, String rawName, String justification) {
    return unitOfWork.withTransaction(() ->
        access
            .requireManage(championshipId)
            .flatMap(actorUserId -> {
              final Category category;
              final String normalizedJustification;
              try {
                category = Category.create(UUID.randomUUID(), championshipId, rawName, now());
                normalizedJustification = normalizeJustification(justification);
              } catch (InvalidCategoryException exception) {
                return Uni.createFrom().failure(exception);
              } catch (IllegalArgumentException exception) {
                return Uni.createFrom()
                    .failure(new CategoryFailure(CategoryFailure.Code.INVALID_JUSTIFICATION));
              }
              return categories
                  .insert(category)
                  .chain(() ->
                      audit.append(
                          event(
                              championshipId,
                              actorUserId,
                              category.id(),
                              BusinessAuditAction.CATEGORY_CREATED,
                              null,
                              category.name(),
                              normalizedJustification)))
                  .replaceWith(category);
            }));
  }

  public Uni<Category> update(
      UUID championshipId,
      UUID categoryId,
      MembershipVersionPrecondition ifMatch,
      boolean nameSupplied,
      String rawName,
      String justification) {
    return unitOfWork.withTransaction(() ->
        access
            .requireManage(championshipId)
            .flatMap(actorUserId ->
                categories
                    .findByChampionshipAndIdForUpdate(championshipId, categoryId)
                    .map(optional ->
                        optional.orElseThrow(
                            () -> new CategoryFailure(CategoryFailure.Code.NOT_FOUND)))
                    .flatMap(current ->
                        updateAuthorized(
                            championshipId,
                            categoryId,
                            ifMatch,
                            nameSupplied,
                            rawName,
                            justification,
                            actorUserId,
                            current))));
  }

  public Uni<Void> delete(
      UUID championshipId,
      UUID categoryId,
      MembershipVersionPrecondition ifMatch,
      String justification) {
    return unitOfWork.withTransaction(() ->
        access
            .requireManage(championshipId)
            .flatMap(actorUserId ->
                categories
                    .findByChampionshipAndIdForUpdate(championshipId, categoryId)
                    .map(optional ->
                        optional.orElseThrow(
                            () -> new CategoryFailure(CategoryFailure.Code.NOT_FOUND)))
                    .flatMap(category ->
                        deleteAuthorized(
                            championshipId,
                            categoryId,
                            ifMatch,
                            justification,
                            actorUserId,
                            category))));
  }

  private Uni<Category> updateAuthorized(
      UUID championshipId,
      UUID categoryId,
      MembershipVersionPrecondition ifMatch,
      boolean nameSupplied,
      String rawName,
      String justification,
      UUID actorUserId,
      Category current) {
    final long expectedVersion;
    try {
      expectedVersion = MembershipConcurrency.expectedVersion(ifMatch);
    } catch (RuntimeException exception) {
      return Uni.createFrom().failure(exception);
    }
    if (current.version() != expectedVersion) {
      return Uni.createFrom().failure(new CategoryFailure(CategoryFailure.Code.VERSION_STALE));
    }
    if (!nameSupplied) return Uni.createFrom().item(current);
    final Category renamed;
    try {
      renamed = current.rename(rawName, now());
    } catch (InvalidCategoryException exception) {
      return Uni.createFrom().failure(exception);
    }
    if (current.name().equals(renamed.name())) return Uni.createFrom().item(current);
    final String normalizedJustification;
    try {
      normalizedJustification = normalizeJustification(justification);
    } catch (IllegalArgumentException exception) {
      return Uni.createFrom()
          .failure(new CategoryFailure(CategoryFailure.Code.INVALID_JUSTIFICATION));
    }
    return categories
        .update(renamed, expectedVersion)
        .flatMap(updated ->
            audit
                .append(
                    event(
                        championshipId,
                        actorUserId,
                        categoryId,
                        BusinessAuditAction.CATEGORY_UPDATED,
                        current.name(),
                        updated.name(),
                        normalizedJustification))
                .replaceWith(updated));
  }

  private Uni<Void> deleteAuthorized(
      UUID championshipId,
      UUID categoryId,
      MembershipVersionPrecondition ifMatch,
      String justification,
      UUID actorUserId,
      Category category) {
    final long expectedVersion;
    try {
      expectedVersion = MembershipConcurrency.expectedVersion(ifMatch);
    } catch (RuntimeException exception) {
      return Uni.createFrom().failure(exception);
    }
    final String normalizedJustification;
    try {
      normalizedJustification = normalizeJustification(justification);
    } catch (IllegalArgumentException exception) {
      return Uni.createFrom()
          .failure(new CategoryFailure(CategoryFailure.Code.INVALID_JUSTIFICATION));
    }
    if (category.version() != expectedVersion) {
      return Uni.createFrom().failure(new CategoryFailure(CategoryFailure.Code.VERSION_STALE));
    }
    return audit
        .append(
            event(
                championshipId,
                actorUserId,
                categoryId,
                BusinessAuditAction.CATEGORY_DELETED,
                category.name(),
                null,
                normalizedJustification))
        .chain(() -> categories.delete(category, expectedVersion));
  }

  private BusinessAuditEvent event(
      UUID championshipId,
      UUID actorUserId,
      UUID categoryId,
      BusinessAuditAction action,
      String before,
      String after,
      String justification) {
    return new BusinessAuditEvent(
        UUID.randomUUID(),
        championshipId,
        actorUserId,
        categoryId,
        action,
        before,
        after,
        justification,
        now());
  }

  private Instant now() {
    return clock.instant().truncatedTo(ChronoUnit.MICROS);
  }

  private String normalizeJustification(String justification) {
    if (justification == null) throw new IllegalArgumentException("justification is required");
    String normalized = justification.strip();
    if (normalized.isEmpty() || normalized.codePointCount(0, normalized.length()) > 500) {
      throw new IllegalArgumentException("justification is invalid");
    }
    return normalized;
  }
}
