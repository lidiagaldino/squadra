package br.com.squadra.resources.v1.team.request;

import br.com.squadra.resources.http.JsonRequestFields;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.Set;

public record TeamCreateRequest(String name, String justification) {

  public static TeamCreateRequest parse(JsonNode body) {
    JsonRequestFields.requireAllowedFields(body, Set.of("name", "justification"));
    return new TeamCreateRequest(
        JsonRequestFields.text(body, "name"), JsonRequestFields.text(body, "justification"));
  }
}
