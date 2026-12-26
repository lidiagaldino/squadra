package br.com.squadra.resources.v1.athlete.request;

import br.com.squadra.application.athlete.InvalidAthleteRequestException;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.Set;

public record AthletePublicAuthorizationPatchRequest(
    boolean authorized,
    boolean attestsAdultEligibility,
    boolean attestsAuthorizationObtained,
    String justification) {

  private static final Set<String> FIELDS =
      Set.of(
          "authorized", "attestsAdultEligibility", "attestsAuthorizationObtained", "justification");

  public static AthletePublicAuthorizationPatchRequest parse(JsonNode body) {
    if (body == null || !body.isObject()) throw new InvalidAthleteRequestException();
    var fields = body.fieldNames();
    while (fields.hasNext()) {
      if (!FIELDS.contains(fields.next())) throw new InvalidAthleteRequestException();
    }

    JsonNode authorized = body.get("authorized");
    JsonNode adultEligibility = body.get("attestsAdultEligibility");
    JsonNode authorizationObtained = body.get("attestsAuthorizationObtained");
    JsonNode justification = body.get("justification");
    if (authorized == null
        || !authorized.isBoolean()
        || (adultEligibility != null && !adultEligibility.isBoolean())
        || (authorizationObtained != null && !authorizationObtained.isBoolean())
        || (justification != null && !justification.isTextual() && !justification.isNull())) {
      throw new InvalidAthleteRequestException();
    }
    return new AthletePublicAuthorizationPatchRequest(
        authorized.booleanValue(),
        adultEligibility != null && adultEligibility.booleanValue(),
        authorizationObtained != null && authorizationObtained.booleanValue(),
        justification == null || justification.isNull() ? null : justification.textValue());
  }
}
