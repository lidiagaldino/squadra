package br.com.squadra.resources.v1.category.request;

import br.com.squadra.resources.http.JsonRequestFields;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.Set;

public record CategoryRemovalRequest(String justification) {

  private static final Set<String> FIELDS = Set.of("justification");

  public static CategoryRemovalRequest parse(JsonNode body) {
    JsonRequestFields.requireAllowedFields(body, FIELDS);
    return new CategoryRemovalRequest(JsonRequestFields.text(body, "justification"));
  }
}
