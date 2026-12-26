package br.com.squadra.resources.v1.roster.request;

import br.com.squadra.resources.http.JsonRequestFields;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.Set;

public record RosterCreateAthleteRequest(
    String fullName, Integer shirtNumber, boolean confirmEquivalentName, String justification) {

  private static final Set<String> FIELDS =
      Set.of("fullName", "shirtNumber", "confirmEquivalentName", "justification");

  public static RosterCreateAthleteRequest parse(JsonNode body) {
    RosterAddRequest.validateFields(body, FIELDS);
    JsonNode name = body.get("fullName");
    JsonNode confirm = body.get("confirmEquivalentName");
    if (name == null || !name.isTextual() || (confirm != null && !confirm.isBoolean())) {
      throw new IllegalArgumentException("invalid athlete request");
    }
    return new RosterCreateAthleteRequest(
        name.textValue(),
        RosterAddRequest.optionalInteger(body, "shirtNumber"),
        confirm != null && confirm.booleanValue(),
        JsonRequestFields.text(body, "justification"));
  }
}
