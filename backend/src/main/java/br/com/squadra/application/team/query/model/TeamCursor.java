package br.com.squadra.application.team.query.model;

import br.com.squadra.application.team.TeamFailure;
import br.com.squadra.domain.team.Team;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Objects;
import java.util.UUID;

public record TeamCursor(
    UUID championshipId, UUID categoryId, String canonicalQuery, String canonicalName, UUID id) {

  private static final int MAX_LENGTH = 2048;

  public static TeamCursor decode(
      String value,
      UUID expectedChampionshipId,
      UUID expectedCategoryId,
      String expectedCanonicalQuery) {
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
      if (parts.length != 5) throw new IllegalArgumentException("invalid cursor");
      UUID championshipId = UUID.fromString(parts[0]);
      UUID categoryId = parts[1].isEmpty() ? null : UUID.fromString(parts[1]);
      String canonicalQuery = parts[2].isEmpty() ? null : decodeText(parts[2]);
      String canonicalName = decodeText(parts[3]);
      UUID id = UUID.fromString(parts[4]);
      if (!championshipId.toString().equals(parts[0])
          || (categoryId != null && !categoryId.toString().equals(parts[1]))
          || !id.toString().equals(parts[4])
          || !championshipId.equals(expectedChampionshipId)
          || !Objects.equals(categoryId, expectedCategoryId)
          || !Objects.equals(canonicalQuery, expectedCanonicalQuery)
          || !isCanonicalTeamName(canonicalName)) {
        throw new IllegalArgumentException("cursor does not match request");
      }
      return new TeamCursor(championshipId, categoryId, canonicalQuery, canonicalName, id);
    } catch (IllegalArgumentException exception) {
      throw new TeamFailure(TeamFailure.Code.INVALID_CURSOR);
    }
  }

  public static String encode(
      UUID championshipId, UUID categoryId, String canonicalQuery, String canonicalName, UUID id) {
    String payload =
        championshipId
            + "\n"
            + (categoryId == null ? "" : categoryId)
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
    try {
      return StandardCharsets.UTF_8
          .newDecoder()
          .onMalformedInput(CodingErrorAction.REPORT)
          .onUnmappableCharacter(CodingErrorAction.REPORT)
          .decode(ByteBuffer.wrap(Base64.getUrlDecoder().decode(value)))
          .toString();
    } catch (CharacterCodingException exception) {
      throw new IllegalArgumentException("invalid UTF-8 text", exception);
    }
  }

  private static boolean isCanonicalTeamName(String value) {
    try {
      return value.codePointCount(0, value.length()) >= 2
          && value.codePointCount(0, value.length()) <= 100
          && Team.canonicalName(Team.normalizeName(value)).equals(value);
    } catch (RuntimeException exception) {
      return false;
    }
  }
}
