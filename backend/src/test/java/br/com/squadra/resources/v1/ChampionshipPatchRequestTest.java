package br.com.squadra.resources.v1;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import br.com.squadra.application.championship.command.model.ChampionshipPatch;
import br.com.squadra.resources.v1.championship.request.ChampionshipPatchRequest;
import br.com.squadra.resources.v1.championship.request.InvalidChampionshipRequestException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class ChampionshipPatchRequestTest {

  private final ObjectMapper mapper = new ObjectMapper();

  @Test
  void preservesOmittedFieldsSeparatelyFromExplicitNulls() throws Exception {
    ChampionshipPatch patch =
        ChampionshipPatchRequest.parse(
            mapper.readTree("{\"description\":null,\"location\":\"New field\"}"));

    assertFalse(patch.name().supplied());
    assertTrue(patch.description().supplied());
    assertEquals(null, patch.description().value());
    assertFalse(patch.startDate().supplied());
    assertFalse(patch.endDate().supplied());
    assertTrue(patch.location().supplied());
    assertEquals("New field", patch.location().value());
    assertFalse(patch.timeZone().supplied());
    assertFalse(patch.isEmpty());
  }

  @Test
  void acceptsEmptyPatchAndPairedNullDateFields() throws Exception {
    ChampionshipPatch empty = ChampionshipPatchRequest.parse(mapper.readTree("{}"));
    ChampionshipPatch clearedDates =
        ChampionshipPatchRequest.parse(mapper.readTree("{\"startDate\":null,\"endDate\":null}"));

    assertTrue(empty.isEmpty());
    assertTrue(clearedDates.startDate().supplied());
    assertEquals(null, clearedDates.startDate().value());
    assertTrue(clearedDates.endDate().supplied());
  }

  @Test
  void parsesIsoLocalDatesAndRejectsMalformedDateValues() throws Exception {
    ChampionshipPatch patch =
        ChampionshipPatchRequest.parse(
            mapper.readTree("{\"startDate\":\"2026-04-03\",\"endDate\":\"2026-04-03\"}"));

    assertEquals("2026-04-03", patch.startDate().value().toString());
    assertThrows(
        InvalidChampionshipRequestException.class,
        () -> ChampionshipPatchRequest.parse(mapper.readTree("{\"startDate\":\"2026-02-30\"}")));
  }

  @Test
  void rejectsNonObjectPayloadsUnsupportedFieldsAndInvalidTypes() {
    assertThrows(
        InvalidChampionshipRequestException.class, () -> ChampionshipPatchRequest.parse(null));
    assertThrows(
        InvalidChampionshipRequestException.class,
        () -> ChampionshipPatchRequest.parse(mapper.createArrayNode()));
    assertThrows(
        InvalidChampionshipRequestException.class,
        () -> ChampionshipPatchRequest.parse(mapper.createObjectNode().put("ownerId", "forged")));
    assertThrows(
        InvalidChampionshipRequestException.class,
        () -> ChampionshipPatchRequest.parse(mapper.createObjectNode().put("name", 12)));
    assertThrows(
        InvalidChampionshipRequestException.class,
        () -> ChampionshipPatchRequest.parse(mapper.createObjectNode().putNull("name")));
    assertThrows(
        InvalidChampionshipRequestException.class,
        () -> ChampionshipPatchRequest.parse(mapper.createObjectNode().putNull("timeZone")));
  }
}
