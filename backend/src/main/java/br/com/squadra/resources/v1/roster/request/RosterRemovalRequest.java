package br.com.squadra.resources.v1.roster.request;

import br.com.squadra.resources.http.JsonRequestFields;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.Set;

public record RosterRemovalRequest(String justification) {

  private static final Set<String> FIELDS = Set.of("justification");

  public static RosterRemovalRequest parse(JsonNode body) {
    RosterAddRequest.validateFields(body, FIELDS);
    return new RosterRemovalRequest(JsonRequestFields.text(body, "justification"));
  }
}
