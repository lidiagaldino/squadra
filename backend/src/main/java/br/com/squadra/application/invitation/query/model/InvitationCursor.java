package br.com.squadra.application.invitation.query.model;

import br.com.squadra.application.invitation.InvalidInvitationCursorException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;

public record InvitationCursor(Instant createdAt, UUID id) {

  private static final int MAX_LENGTH = 256;

  public static InvitationCursor decode(String value) {
    try {
      if (value == null || value.length() > MAX_LENGTH || !value.startsWith("v1_")) {
        throw new IllegalArgumentException("invalid cursor");
      }
      String encoded = value.substring(3);
      if (encoded.isEmpty() || !encoded.matches("[A-Za-z0-9_-]+")) {
        throw new IllegalArgumentException("invalid cursor");
      }
      String[] parts =
          new String(Base64.getUrlDecoder().decode(encoded), StandardCharsets.UTF_8)
              .split("\\|", -1);
      if (parts.length != 2) {
        throw new IllegalArgumentException("invalid cursor");
      }
      Instant createdAt = Instant.parse(parts[0]);
      UUID id = UUID.fromString(parts[1]);
      if (!createdAt.toString().equals(parts[0]) || !id.toString().equals(parts[1])) {
        throw new IllegalArgumentException("invalid cursor");
      }
      return new InvitationCursor(createdAt, id);
    } catch (RuntimeException exception) {
      throw new InvalidInvitationCursorException();
    }
  }

  public static String encode(Instant createdAt, UUID id) {
    String payload = createdAt + "|" + id;
    return "v1_"
        + Base64.getUrlEncoder()
            .withoutPadding()
            .encodeToString(payload.getBytes(StandardCharsets.UTF_8));
  }
}
