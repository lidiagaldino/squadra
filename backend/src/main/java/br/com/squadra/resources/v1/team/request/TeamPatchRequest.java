package br.com.squadra.resources.v1.team.request;

import br.com.squadra.resources.http.JsonRequestFields;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.Set;

public record TeamPatchRequest(boolean nameSupplied, String name, String justification) {

  private static final Set<String> FIELDS = Set.of("name", "justification");

  public static TeamPatchRequest parse(JsonNode body) {
    JsonRequestFields.requireAllowedFields(body, FIELDS);
    if (body.has("name") && body.get("name").isNull()) {
      throw new IllegalArgumentException("name cannot be null");
    }
    return new TeamPatchRequest(
        body.has("name"),
        body.has("name") ? JsonRequestFields.text(body, "name") : null,
        JsonRequestFields.text(body, "justification"));
  }
}
