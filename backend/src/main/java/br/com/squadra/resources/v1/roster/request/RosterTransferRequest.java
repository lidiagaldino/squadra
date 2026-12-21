package br.com.squadra.resources.v1.roster.request;

import br.com.squadra.resources.http.JsonRequestFields;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.Set;
import java.util.UUID;

public record RosterTransferRequest(UUID targetTeamId, Integer shirtNumber, String justification) {

  private static final Set<String> FIELDS = Set.of("targetTeamId", "shirtNumber", "justification");

  public static RosterTransferRequest parse(JsonNode body) {
    RosterAddRequest.validateFields(body, FIELDS);
    JsonNode targetTeam = body.get("targetTeamId");
    if (targetTeam == null || !targetTeam.isTextual()) {
      throw new IllegalArgumentException("invalid targetTeamId");
    }
    return new RosterTransferRequest(
        RosterAddRequest.uuid(targetTeam.textValue()),
        RosterAddRequest.optionalInteger(body, "shirtNumber"),
        JsonRequestFields.text(body, "justification"));
  }
}
