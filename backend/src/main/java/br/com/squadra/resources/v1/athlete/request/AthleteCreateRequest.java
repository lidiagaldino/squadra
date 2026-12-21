package br.com.squadra.resources.v1.athlete.request;

import br.com.squadra.application.athlete.InvalidAthleteRequestException;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.Iterator;
import java.util.Set;

public record AthleteCreateRequest(
    String fullName, boolean confirmEquivalentName, String justification) {

  private static final Set<String> FIELDS =
      Set.of("fullName", "confirmEquivalentName", "justification");

  public static AthleteCreateRequest parse(JsonNode body) {
    validateObject(body);
    JsonNode fullName = body.get("fullName");
    JsonNode confirm = body.get("confirmEquivalentName");
    JsonNode justification = body.get("justification");
    if (fullName == null
        || !fullName.isTextual()
        || (confirm != null && !confirm.isBoolean())
        || justification == null
        || !justification.isTextual()) {
      throw new InvalidAthleteRequestException();
    }
    return new AthleteCreateRequest(
        fullName.textValue(), confirm != null && confirm.booleanValue(), justification.textValue());
  }

  static void validateObject(JsonNode body) {
    if (body == null || !body.isObject()) throw new IllegalArgumentException("body must be object");
    Iterator<String> fields = body.fieldNames();
    while (fields.hasNext()) {
      if (!FIELDS.contains(fields.next())) {
        throw new IllegalArgumentException("unsupported request field");
      }
    }
  }
}
