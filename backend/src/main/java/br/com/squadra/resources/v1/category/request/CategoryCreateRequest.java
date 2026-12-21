package br.com.squadra.resources.v1.category.request;

import br.com.squadra.resources.http.JsonRequestFields;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.Set;

public record CategoryCreateRequest(String name, String justification) {

  public static CategoryCreateRequest parse(JsonNode body) {
    JsonRequestFields.requireAllowedFields(body, Set.of("name", "justification"));
    return new CategoryCreateRequest(
        JsonRequestFields.text(body, "name"), JsonRequestFields.text(body, "justification"));
  }
}
