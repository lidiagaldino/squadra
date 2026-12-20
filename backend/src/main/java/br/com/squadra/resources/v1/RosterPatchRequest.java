package br.com.squadra.resources.v1;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Set;

public record RosterPatchRequest(
    boolean shirtNumberSupplied, Integer shirtNumber, String justification) {

  private static final Set<String> FIELDS = Set.of("shirtNumber", "justification");

  public static RosterPatchRequest parse(JsonNode body) {
    RosterAddRequest.validateFields(body, FIELDS);
    String justification =
        body.has("justification") ? CategoryCreateRequest.text(body, "justification") : null;
    return new RosterPatchRequest(
        body.has("shirtNumber"),
        body.has("shirtNumber") ? RosterAddRequest.optionalInteger(body, "shirtNumber") : null,
        justification);
  }
}
