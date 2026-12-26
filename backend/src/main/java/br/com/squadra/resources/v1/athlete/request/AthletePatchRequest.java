package br.com.squadra.resources.v1.athlete.request;

import br.com.squadra.application.athlete.InvalidAthleteRequestException;
import com.fasterxml.jackson.databind.JsonNode;

public record AthletePatchRequest(
    String fullName, boolean confirmEquivalentName, String justification) {

  public static AthletePatchRequest parse(JsonNode body) {
    AthleteCreateRequest.validateObject(body);
    JsonNode fullName = body.get("fullName");
    JsonNode confirm = body.get("confirmEquivalentName");
    JsonNode justification = body.get("justification");
    if (fullName == null
        || !fullName.isTextual()
        || (confirm != null && !confirm.isBoolean())
        || (justification != null && !justification.isTextual())) {
      throw new InvalidAthleteRequestException();
    }
    return new AthletePatchRequest(
        fullName.textValue(),
        confirm != null && confirm.booleanValue(),
        justification == null || justification.isNull() ? null : justification.textValue());
  }
}
