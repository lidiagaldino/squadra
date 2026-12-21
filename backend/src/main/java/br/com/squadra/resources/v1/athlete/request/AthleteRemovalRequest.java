package br.com.squadra.resources.v1.athlete.request;

import br.com.squadra.application.athlete.InvalidAthleteRequestException;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.Iterator;
import java.util.Set;

public record AthleteRemovalRequest(String justification) {

  private static final Set<String> FIELDS = Set.of("justification");

  public static AthleteRemovalRequest parse(JsonNode body) {
    if (body == null || !body.isObject()) throw new IllegalArgumentException("body must be object");
    Iterator<String> fields = body.fieldNames();
    while (fields.hasNext()) {
      if (!FIELDS.contains(fields.next())) {
        throw new IllegalArgumentException("unsupported request field");
      }
    }
    JsonNode justification = body.get("justification");
    if (justification == null || !justification.isTextual()) {
      throw new InvalidAthleteRequestException();
    }
    return new AthleteRemovalRequest(justification.textValue());
  }
}
