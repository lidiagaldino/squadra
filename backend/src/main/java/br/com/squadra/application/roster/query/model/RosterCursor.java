package br.com.squadra.application.roster.query.model;

import br.com.squadra.application.roster.RosterFailure;
import br.com.squadra.domain.athlete.Athlete;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Objects;
import java.util.UUID;

public record RosterCursor(
    UUID championshipId,
    UUID categoryId,
    UUID teamId,
    String canonicalQuery,
    String canonicalName,
    UUID membershipId) {

  private static final int MAX_LENGTH = 2048;

  public static RosterCursor decode(
      String value,
      UUID expectedChampionshipId,
      UUID expectedCategoryId,
      UUID expectedTeamId,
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
      if (parts.length != 6) throw new IllegalArgumentException("invalid cursor");
      UUID championshipId = UUID.fromString(parts[0]);
      UUID categoryId = UUID.fromString(parts[1]);
      UUID teamId = UUID.fromString(parts[2]);
      String canonicalQuery = parts[3].isEmpty() ? null : decodeText(parts[3]);
      String canonicalName = decodeText(parts[4]);
      UUID membershipId = UUID.fromString(parts[5]);
      if (!championshipId.toString().equals(parts[0])
          || !categoryId.toString().equals(parts[1])
          || !teamId.toString().equals(parts[2])
          || !membershipId.toString().equals(parts[5])
          || !championshipId.equals(expectedChampionshipId)
          || !categoryId.equals(expectedCategoryId)
          || !teamId.equals(expectedTeamId)
          || !Objects.equals(canonicalQuery, expectedCanonicalQuery)
          || !isCanonicalName(canonicalName)) {
        throw new IllegalArgumentException("cursor does not match request");
      }
      return new RosterCursor(
          championshipId, categoryId, teamId, canonicalQuery, canonicalName, membershipId);
    } catch (IllegalArgumentException | IndexOutOfBoundsException exception) {
      throw new RosterFailure(RosterFailure.Code.INVALID_CURSOR);
    }
  }

  public static String encode(
      UUID championshipId,
      UUID categoryId,
      UUID teamId,
      String canonicalQuery,
      String canonicalName,
      UUID membershipId) {
    String payload =
        championshipId
            + "\n"
            + categoryId
            + "\n"
            + teamId
            + "\n"
            + encodeText(canonicalQuery == null ? "" : canonicalQuery)
            + "\n"
            + encodeText(canonicalName)
            + "\n"
            + membershipId;
    return "v1_"
        + Base64.getUrlEncoder()
            .withoutPadding()
            .encodeToString(payload.getBytes(StandardCharsets.UTF_8));
  }

  private static boolean isCanonicalName(String value) {
    try {
      return value.codePointCount(0, value.length()) >= 2
          && value.codePointCount(0, value.length()) <= 120
          && Athlete.canonicalName(Athlete.normalizeName(value)).equals(value);
    } catch (RuntimeException exception) {
      return false;
    }
  }

  private static String encodeText(String value) {
    return Base64.getUrlEncoder()
        .withoutPadding()
        .encodeToString(value.getBytes(StandardCharsets.UTF_8));
  }

  private static String decodeText(String value) {
    if (value.isEmpty()) throw new IllegalArgumentException("invalid text");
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
}
