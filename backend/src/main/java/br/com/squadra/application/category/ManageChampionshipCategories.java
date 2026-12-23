package br.com.squadra.application.category;

import br.com.squadra.application.access.BusinessAuditEventRepository;
import br.com.squadra.application.championship.ChampionshipMemberPermissionRepository;
import br.com.squadra.application.championship.ChampionshipMemberRepository;
import br.com.squadra.application.championship.ChampionshipNotFoundException;
import br.com.squadra.application.championship.InsufficientChampionshipPermissionException;
import br.com.squadra.application.championship.LocalIdentityNotProvisionedException;
import br.com.squadra.application.championship.MembershipPrecondition;
import br.com.squadra.application.user.CurrentIdentityProvider;
import br.com.squadra.application.user.ReactiveUnitOfWork;
import br.com.squadra.application.user.UserRepository;
import br.com.squadra.domain.access.BusinessAuditAction;
import br.com.squadra.domain.access.BusinessAuditEvent;
import br.com.squadra.domain.category.Category;
import br.com.squadra.domain.category.InvalidCategoryException;
import br.com.squadra.domain.category.InvalidCategoryQueryException;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.domain.championship.MembershipRole;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class ManageChampionshipCategories {

  public static final int DEFAULT_PAGE_SIZE = 20;
  public static final int MAX_PAGE_SIZE = 100;

  private final CurrentIdentityProvider identities;
  private final UserRepository users;
  private final ChampionshipMemberRepository members;
  private final ChampionshipMemberPermissionRepository permissions;
  private final CategoryRepository categories;
  private final BusinessAuditEventRepository audit;
  private final ReactiveUnitOfWork unitOfWork;
  private final Clock clock;

  @Inject
  public ManageChampionshipCategories(
      CurrentIdentityProvider identities,
      UserRepository users,
      ChampionshipMemberRepository members,
      ChampionshipMemberPermissionRepository permissions,
      CategoryRepository categories,
      BusinessAuditEventRepository audit,
      ReactiveUnitOfWork unitOfWork,
      Clock clock) {
    this.identities = identities;
    this.users = users;
    this.members = members;
    this.permissions = permissions;
    this.categories = categories;
    this.audit = audit;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  public Uni<CategoryPage> list(
      UUID championshipId, Integer requestedLimit, String encodedCursor, String rawQuery) {
    return unitOfWork.withSession(() ->
        authorizeRead(championshipId)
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
        authorizeRead(championshipId)
            .flatMap(ignored ->
                categories
                    .findByChampionshipAndId(championshipId, categoryId)
                    .map(optional ->
                        optional.orElseThrow(
                            () -> new CategoryFailure(CategoryFailure.Code.NOT_FOUND)))));
  }

  public Uni<Category> create(UUID championshipId, String rawName, String justification) {
    return unitOfWork.withTransaction(() ->
        authorizeManage(championshipId)
            .flatMap(actor -> {
              final Category category;
              final String normalizedJustification;
              try {
                var now = now();
                category = Category.create(UUID.randomUUID(), championshipId, rawName, now);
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
                              actor.userId(),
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
      String ifMatch,
      boolean nameSupplied,
      String rawName,
      String justification) {
    return unitOfWork.withTransaction(() ->
        authorizeManage(championshipId)
            .flatMap(actor ->
                categories
                    .findByChampionshipAndIdForUpdate(championshipId, categoryId)
                    .map(optional ->
                        optional.orElseThrow(
                            () -> new CategoryFailure(CategoryFailure.Code.NOT_FOUND)))
                    .flatMap(current -> {
                      final long expectedVersion;
                      try {
                        expectedVersion = MembershipPrecondition.expectedVersion(ifMatch);
                      } catch (RuntimeException exception) {
                        return Uni.createFrom().failure(exception);
                      }
                      if (current.version() != expectedVersion) {
                        return Uni.createFrom()
                            .failure(new CategoryFailure(CategoryFailure.Code.VERSION_STALE));
                      }
                      if (!nameSupplied) return Uni.createFrom().item(current);
                      final Category renamed;
                      try {
                        renamed = current.rename(rawName, now());
                      } catch (InvalidCategoryException exception) {
                        return Uni.createFrom().failure(exception);
                      }
                      if (current.name().equals(renamed.name())) {
                        return Uni.createFrom().item(current);
                      }
                      final String normalizedJustification;
                      try {
                        normalizedJustification = normalizeJustification(justification);
                      } catch (IllegalArgumentException exception) {
                        return Uni.createFrom()
                            .failure(
                                new CategoryFailure(CategoryFailure.Code.INVALID_JUSTIFICATION));
                      }
                      return categories
                          .update(renamed, expectedVersion)
                          .flatMap(updated ->
                              audit
                                  .append(
                                      event(
                                          championshipId,
                                          actor.userId(),
                                          categoryId,
                                          BusinessAuditAction.CATEGORY_UPDATED,
                                          current.name(),
                                          updated.name(),
                                          normalizedJustification))
                                  .replaceWith(updated));
                    })));
  }

  public Uni<Void> delete(
      UUID championshipId, UUID categoryId, String ifMatch, String justification) {
    return unitOfWork.withTransaction(() ->
        authorizeManage(championshipId)
            .flatMap(actor ->
                categories
                    .findByChampionshipAndIdForUpdate(championshipId, categoryId)
                    .map(optional ->
                        optional.orElseThrow(
                            () -> new CategoryFailure(CategoryFailure.Code.NOT_FOUND)))
                    .flatMap(category -> {
                      final long expectedVersion;
                      try {
                        expectedVersion = MembershipPrecondition.expectedVersion(ifMatch);
                      } catch (RuntimeException exception) {
                        return Uni.createFrom().failure(exception);
                      }
                      final String normalizedJustification;
                      try {
                        normalizedJustification = normalizeJustification(justification);
                      } catch (IllegalArgumentException exception) {
                        return Uni.createFrom()
                            .failure(
                                new CategoryFailure(CategoryFailure.Code.INVALID_JUSTIFICATION));
                      }
                      if (category.version() != expectedVersion) {
                        return Uni.createFrom()
                            .failure(new CategoryFailure(CategoryFailure.Code.VERSION_STALE));
                      }
                      return audit
                          .append(
                              event(
                                  championshipId,
                                  actor.userId(),
                                  categoryId,
                                  BusinessAuditAction.CATEGORY_DELETED,
                                  category.name(),
                                  null,
                                  normalizedJustification))
                          .chain(() -> categories.delete(category, expectedVersion));
                    })));
  }

  private Uni<Actor> authorizeRead(UUID championshipId) {
    return currentUserId()
        .flatMap(userId ->
            members
                .findByChampionshipAndUser(championshipId, userId)
                .map(optional -> {
                  optional.orElseThrow(ChampionshipNotFoundException::new);
                  return new Actor(userId);
                }));
  }

  private Uni<Actor> authorizeManage(UUID championshipId) {
    return currentUserId()
        .flatMap(userId ->
            members
                .findByChampionshipAndUser(championshipId, userId)
                .map(optional -> optional.orElseThrow(ChampionshipNotFoundException::new))
                .flatMap(member -> {
                  if (member.role() == MembershipRole.OWNER) {
                    return Uni.createFrom().item(new Actor(userId));
                  }
                  return permissions
                      .findForMember(championshipId, userId)
                      .map(grants -> {
                        if (!grants.contains(MembershipPermission.MANAGE_CATEGORIES)) {
                          throw new InsufficientChampionshipPermissionException();
                        }
                        return new Actor(userId);
                      });
                }));
  }

  private Uni<UUID> currentUserId() {
    var identity = identities.currentIdentity();
    return users
        .findByIssuerAndSubject(identity.issuer(), identity.subject())
        .map(optional -> optional.orElseThrow(LocalIdentityNotProvisionedException::new))
        .map(user -> user.id());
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

  private record Actor(UUID userId) {}
}
