package br.com.squadra.resources.v1.invitation.mapper;

import br.com.squadra.resources.v1.invitation.request.CreateChampionshipInvitationRequest;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.Iterator;
import java.util.Set;
import java.util.UUID;

public final class InvitationRequestMapper {

  private static final Set<String> CREATE_FIELDS = Set.of("recipientUserId");

  private InvitationRequestMapper() {}

  public static CreateChampionshipInvitationRequest createChampionshipInvitation(JsonNode body) {
    if (body == null || !body.isObject()) {
      throw new IllegalArgumentException("invitation request must be an object");
    }
    Iterator<String> fields = body.fieldNames();
    while (fields.hasNext()) {
      if (!CREATE_FIELDS.contains(fields.next())) {
        throw new IllegalArgumentException("invitation request contains unsupported fields");
      }
    }
    JsonNode recipient = body.get("recipientUserId");
    if (recipient == null || !recipient.isTextual()) {
      throw new IllegalArgumentException("recipientUserId is required");
    }
    String value = recipient.textValue();
    UUID id = UUID.fromString(value);
    if (!id.toString().equals(value)) {
      throw new IllegalArgumentException("recipientUserId must be a canonical UUID");
    }
    return new CreateChampionshipInvitationRequest(id);
  }
}
