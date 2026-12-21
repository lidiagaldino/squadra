package br.com.squadra.resources.v1.team.request;

import br.com.squadra.resources.http.JsonRequestFields;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.Set;

public record TeamRemovalRequest(String justification) {

  private static final Set<String> FIELDS = Set.of("justification");

  public static TeamRemovalRequest parse(JsonNode body) {
    JsonRequestFields.requireAllowedFields(body, FIELDS);
    return new TeamRemovalRequest(JsonRequestFields.text(body, "justification"));
  }
}
