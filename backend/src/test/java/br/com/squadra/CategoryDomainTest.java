package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import br.com.squadra.domain.category.Category;
import br.com.squadra.domain.category.InvalidCategoryException;
import br.com.squadra.domain.category.InvalidCategoryQueryException;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CategoryDomainTest {

  private static final Instant NOW = Instant.parse("2026-12-18T15:00:00Z");

  @Test
  void normalizesWhitespaceAndPreservesDisplayCaseAndAccents() {
    var category =
        Category.create(UUID.randomUUID(), UUID.randomUUID(), "  Adulto\t  FEMININO ", NOW);

    assertEquals("Adulto FEMININO", category.name());
    assertEquals("adulto feminino", category.canonicalName());
    assertEquals(
        "Ação", Category.create(UUID.randomUUID(), category.championshipId(), "Ação", NOW).name());
  }

  @Test
  void enforcesNormalizedUnicodeCodePointLengthBoundaries() {
    assertEquals(
        2,
        Category.create(UUID.randomUUID(), UUID.randomUUID(), "😀x", NOW)
            .name()
            .codePointCount(0, 3));
    assertEquals(
        60,
        Category.create(UUID.randomUUID(), UUID.randomUUID(), "x".repeat(60), NOW).name().length());
    assertThrows(
        InvalidCategoryException.class,
        () -> Category.create(UUID.randomUUID(), UUID.randomUUID(), "x", NOW));
    assertThrows(
        InvalidCategoryException.class,
        () -> Category.create(UUID.randomUUID(), UUID.randomUUID(), "x".repeat(61), NOW));
    assertThrows(
        InvalidCategoryException.class,
        () -> Category.create(UUID.randomUUID(), UUID.randomUUID(), "   ", NOW));
  }

  @Test
  void canonicalizesSearchAndValidatesItsNormalizedLength() {
    assertEquals("a_b%", Category.normalizeSearchQuery("  A_B%  "));
    assertEquals("x", Category.normalizeSearchQuery(" x "));
    assertEquals("x".repeat(100), Category.normalizeSearchQuery("x".repeat(100)));
    assertThrows(InvalidCategoryQueryException.class, () -> Category.normalizeSearchQuery("  "));
    assertThrows(
        InvalidCategoryQueryException.class, () -> Category.normalizeSearchQuery("x".repeat(101)));
  }

  @Test
  void renamePreservesIdentityAndVersionUntilPersistenceAdvancesIt() {
    var category = Category.create(UUID.randomUUID(), UUID.randomUUID(), "Adulto", NOW);
    var renamed = category.rename(" ADULTO  FEMININO ", NOW.plusSeconds(5));

    assertEquals(category.id(), renamed.id());
    assertEquals(category.championshipId(), renamed.championshipId());
    assertEquals(category.createdAt(), renamed.createdAt());
    assertEquals(0, renamed.version());
    assertEquals("ADULTO FEMININO", renamed.name());
    assertEquals(3, renamed.withVersion(3).version());
  }
}
