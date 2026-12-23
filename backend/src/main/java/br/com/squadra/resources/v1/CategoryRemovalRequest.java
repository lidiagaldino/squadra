package br.com.squadra.resources.v1;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Iterator;
import java.util.Set;

public record CategoryRemovalRequest(String justification) {

  private static final Set<String> FIELDS = Set.of("justification");

  public static CategoryRemovalRequest parse(JsonNode body) {
    if (body == null || !body.isObject()) {
      throw new IllegalArgumentException("request must be an object");
    }
    Iterator<String> fields = body.fieldNames();
    while (fields.hasNext()) {
      if (!FIELDS.contains(fields.next())) {
        throw new IllegalArgumentException("request contains unsupported fields");
      }
    }
    return new CategoryRemovalRequest(CategoryCreateRequest.text(body, "justification"));
  }
}
