package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import br.com.squadra.application.category.CategoryFailure;
import br.com.squadra.application.category.query.model.CategoryCursor;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CategoryCursorTest {

  @Test
  void encodesAndValidatesChampionshipAndSearchFilter() {
    UUID championshipId = UUID.randomUUID();
    UUID categoryId = UUID.randomUUID();
    String encoded = CategoryCursor.encode(championshipId, "adulto", "adulto|feminino", categoryId);

    var cursor = CategoryCursor.decode(encoded, championshipId, "adulto");

    assertEquals(championshipId, cursor.championshipId());
    assertEquals("adulto", cursor.canonicalQuery());
    assertEquals("adulto|feminino", cursor.canonicalName());
    assertEquals(categoryId, cursor.id());
    assertThrows(
        CategoryFailure.class, () -> CategoryCursor.decode(encoded, UUID.randomUUID(), "adulto"));
    assertThrows(
        CategoryFailure.class, () -> CategoryCursor.decode(encoded, championshipId, "juvenil"));
  }

  @Test
  void rejectsMalformedAndNonCanonicalCursors() {
    UUID championshipId = UUID.randomUUID();
    assertThrows(
        CategoryFailure.class, () -> CategoryCursor.decode("invalid", championshipId, null));
    assertThrows(CategoryFailure.class, () -> CategoryCursor.decode("v1_@@", championshipId, null));
    assertThrows(
        CategoryFailure.class,
        () -> CategoryCursor.decode("v1_" + "a".repeat(2050), championshipId, null));
  }
}
