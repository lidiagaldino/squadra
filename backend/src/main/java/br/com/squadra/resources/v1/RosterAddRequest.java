package br.com.squadra.resources.v1;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Iterator;
import java.util.Set;
import java.util.UUID;

public record RosterAddRequest(UUID athleteId, Integer shirtNumber, String justification) {

  private static final Set<String> FIELDS = Set.of("athleteId", "shirtNumber", "justification");

  public static RosterAddRequest parse(JsonNode body) {
    validateFields(body, FIELDS);
    JsonNode athlete = body.get("athleteId");
    if (athlete == null || !athlete.isTextual())
      throw new IllegalArgumentException("invalid athleteId");
    return new RosterAddRequest(
        uuid(athlete.textValue()),
        optionalInteger(body, "shirtNumber"),
        CategoryCreateRequest.text(body, "justification"));
  }

  static void validateFields(JsonNode body, Set<String> fields) {
    if (body == null || !body.isObject()) throw new IllegalArgumentException("body must be object");
    Iterator<String> names = body.fieldNames();
    while (names.hasNext()) {
      if (!fields.contains(names.next())) throw new IllegalArgumentException("unsupported field");
    }
  }

  static Integer optionalInteger(JsonNode body, String field) {
    JsonNode value = body.get(field);
    if (value == null || value.isNull()) return null;
    if (!value.isIntegralNumber() || !value.canConvertToInt()) {
      throw new IllegalArgumentException("invalid integer field");
    }
    return value.intValue();
  }

  static UUID uuid(String value) {
    try {
      UUID parsed = UUID.fromString(value);
      if (!parsed.toString().equals(value)) throw new IllegalArgumentException("invalid UUID");
      return parsed;
    } catch (IllegalArgumentException exception) {
      throw new IllegalArgumentException("invalid UUID", exception);
    }
  }
}
