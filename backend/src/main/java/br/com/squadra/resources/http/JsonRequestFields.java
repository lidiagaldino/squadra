package br.com.squadra.resources.http;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Iterator;
import java.util.Set;

public final class JsonRequestFields {

  private JsonRequestFields() {}

  public static void requireAllowedFields(JsonNode body, Set<String> allowedFields) {
    if (body == null || !body.isObject()) {
      throw new IllegalArgumentException("request must be an object");
    }
    Iterator<String> fields = body.fieldNames();
    while (fields.hasNext()) {
      if (!allowedFields.contains(fields.next())) {
        throw new IllegalArgumentException("request contains unsupported fields");
      }
    }
  }

  public static String text(JsonNode body, String field) {
    JsonNode value = body.get(field);
    if (value == null || value.isNull()) return null;
    if (!value.isTextual()) throw new IllegalArgumentException("field must be text");
    return value.textValue();
  }
}
