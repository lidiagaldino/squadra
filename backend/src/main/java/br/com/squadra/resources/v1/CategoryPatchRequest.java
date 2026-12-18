package br.com.squadra.resources.v1;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Iterator;
import java.util.Set;

public record CategoryPatchRequest(boolean nameSupplied, String name, String justification) {

  private static final Set<String> FIELDS = Set.of("name", "justification");

  public static CategoryPatchRequest parse(JsonNode body) {
    if (body == null || !body.isObject()) {
      throw new IllegalArgumentException("request must be an object");
    }
    Iterator<String> fields = body.fieldNames();
    while (fields.hasNext()) {
      if (!FIELDS.contains(fields.next())) {
        throw new IllegalArgumentException("request contains unsupported fields");
      }
    }
    if (body.has("name") && body.get("name").isNull()) {
      throw new IllegalArgumentException("name cannot be null");
    }
    return new CategoryPatchRequest(
        body.has("name"),
        body.has("name") ? CategoryCreateRequest.text(body, "name") : null,
        CategoryCreateRequest.text(body, "justification"));
  }
}
