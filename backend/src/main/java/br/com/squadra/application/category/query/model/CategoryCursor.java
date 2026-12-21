package br.com.squadra.application.category.query.model;

import br.com.squadra.application.category.CategoryFailure;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.UUID;

public record CategoryCursor(
    UUID championshipId, String canonicalQuery, String canonicalName, UUID id) {

  private static final int MAX_LENGTH = 2048;

  public static CategoryCursor decode(
      String value, UUID expectedChampionshipId, String expectedCanonicalQuery) {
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
              .split("\\n", -1);
      if (parts.length != 4) {
        throw new IllegalArgumentException("invalid cursor");
      }
      UUID championshipId = UUID.fromString(parts[0]);
      String canonicalQuery = parts[1].isEmpty() ? null : decodeText(parts[1]);
      String canonicalName = decodeText(parts[2]);
      UUID id = UUID.fromString(parts[3]);
      if (!championshipId.toString().equals(parts[0])
          || !id.toString().equals(parts[3])
          || !championshipId.equals(expectedChampionshipId)
          || !java.util.Objects.equals(canonicalQuery, expectedCanonicalQuery)
          || canonicalName.isBlank()) {
        throw new IllegalArgumentException("cursor does not match the request");
      }
      return new CategoryCursor(championshipId, canonicalQuery, canonicalName, id);
    } catch (IllegalArgumentException exception) {
      throw new CategoryFailure(CategoryFailure.Code.INVALID_CURSOR);
    }
  }

  public static String encode(
      UUID championshipId, String canonicalQuery, String canonicalName, UUID id) {
    String payload =
        championshipId
            + "\n"
            + encodeText(canonicalQuery == null ? "" : canonicalQuery)
            + "\n"
            + encodeText(canonicalName)
            + "\n"
            + id;
    return "v1_"
        + Base64.getUrlEncoder()
            .withoutPadding()
            .encodeToString(payload.getBytes(StandardCharsets.UTF_8));
  }

  private static String encodeText(String value) {
    return Base64.getUrlEncoder()
        .withoutPadding()
        .encodeToString(value.getBytes(StandardCharsets.UTF_8));
  }

  private static String decodeText(String value) {
    if (value.isEmpty()) return "";
    if (!value.matches("[A-Za-z0-9_-]+")) throw new IllegalArgumentException("invalid text");
    return new String(Base64.getUrlDecoder().decode(value), StandardCharsets.UTF_8);
  }
}
