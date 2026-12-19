package br.com.squadra.resources.v1;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Iterator;

public record TeamRemovalRequest(String justification) {

  public static TeamRemovalRequest parse(JsonNode body) {
    if (body == null || !body.isObject()) {
      throw new IllegalArgumentException("request must be an object");
    }
    Iterator<String> fields = body.fieldNames();
    while (fields.hasNext()) {
      if (!"justification".equals(fields.next())) {
        throw new IllegalArgumentException("request contains unsupported fields");
      }
    }
    return new TeamRemovalRequest(CategoryCreateRequest.text(body, "justification"));
  }
}
