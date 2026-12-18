package br.com.squadra.resources.v1;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Iterator;
import java.util.Set;

public record CategoryCreateRequest(String name, String justification) {

  private static final Set<String> FIELDS = Set.of("name", "justification");

  public static CategoryCreateRequest parse(JsonNode body) {
    requireAllowedFields(body);
    return new CategoryCreateRequest(text(body, "name"), text(body, "justification"));
  }

  static void requireAllowedFields(JsonNode body) {
    if (body == null || !body.isObject()) {
      throw new IllegalArgumentException("request must be an object");
    }
    Iterator<String> fields = body.fieldNames();
    while (fields.hasNext()) {
      if (!FIELDS.contains(fields.next())) {
        throw new IllegalArgumentException("request contains unsupported fields");
      }
    }
  }

  static String text(JsonNode body, String field) {
    JsonNode value = body.get(field);
    if (value == null || value.isNull()) return null;
    if (!value.isTextual()) throw new IllegalArgumentException("field must be text");
    return value.textValue();
  }
}
