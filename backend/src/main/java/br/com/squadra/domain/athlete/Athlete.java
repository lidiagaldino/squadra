package br.com.squadra.domain.athlete;

import java.time.Instant;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;

public record Athlete(
    UUID id,
    UUID championshipId,
    String fullName,
    String canonicalName,
    Instant createdAt,
    Instant updatedAt,
    long version,
    boolean publicRosterAuthorized,
    UUID publicRosterAuthorizationChangedBy,
    Instant publicRosterAuthorizationChangedAt) {

  public Athlete(
      UUID id,
      UUID championshipId,
      String fullName,
      String canonicalName,
      Instant createdAt,
      Instant updatedAt,
      long version) {
    this(
        id,
        championshipId,
        fullName,
        canonicalName,
        createdAt,
        updatedAt,
        version,
        false,
        null,
        null);
  }

  public Athlete {
    Objects.requireNonNull(id, "id is required");
    Objects.requireNonNull(championshipId, "championshipId is required");
    Objects.requireNonNull(fullName, "fullName is required");
    Objects.requireNonNull(canonicalName, "canonicalName is required");
    Objects.requireNonNull(createdAt, "createdAt is required");
    Objects.requireNonNull(updatedAt, "updatedAt is required");
    if (!normalizeName(fullName).equals(fullName)
        || !canonicalName(fullName).equals(canonicalName)) {
      throw new IllegalArgumentException("athlete names must be normalized");
    }
    validateName(fullName);
    if (updatedAt.isBefore(createdAt)) {
      throw new IllegalArgumentException("updatedAt cannot precede createdAt");
    }
    if (version < 0) throw new IllegalArgumentException("version cannot be negative");
    if ((publicRosterAuthorizationChangedBy == null)
        != (publicRosterAuthorizationChangedAt == null)) {
      throw new IllegalArgumentException("public authorization actor and timestamp must be paired");
    }
    if (publicRosterAuthorized
        && (publicRosterAuthorizationChangedBy == null
            || publicRosterAuthorizationChangedAt == null)) {
      throw new IllegalArgumentException("authorized athlete requires authorization metadata");
    }
    if (publicRosterAuthorizationChangedAt != null
        && publicRosterAuthorizationChangedAt.isBefore(createdAt)) {
      throw new IllegalArgumentException("authorization timestamp cannot precede creation");
    }
  }

  public static Athlete create(UUID id, UUID championshipId, String rawFullName, Instant now) {
    String fullName = normalizeName(rawFullName);
    validateName(fullName);
    return new Athlete(
        id, championshipId, fullName, canonicalName(fullName), now, now, 0, false, null, null);
  }

  public Athlete rename(String rawFullName, Instant now) {
    String normalized = normalizeName(rawFullName);
    validateName(normalized);
    return new Athlete(
        id,
        championshipId,
        normalized,
        canonicalName(normalized),
        createdAt,
        now,
        version,
        publicRosterAuthorized,
        publicRosterAuthorizationChangedBy,
        publicRosterAuthorizationChangedAt);
  }

  public Athlete withVersion(long updatedVersion) {
    return new Athlete(
        id,
        championshipId,
        fullName,
        canonicalName,
        createdAt,
        updatedAt,
        updatedVersion,
        publicRosterAuthorized,
        publicRosterAuthorizationChangedBy,
        publicRosterAuthorizationChangedAt);
  }

  public Athlete changePublicRosterAuthorization(
      boolean authorized, UUID actorUserId, Instant now) {
    Objects.requireNonNull(actorUserId, "actorUserId is required");
    Objects.requireNonNull(now, "authorization timestamp is required");
    if (now.isBefore(createdAt)) {
      throw new IllegalArgumentException("authorization timestamp cannot precede creation");
    }
    return new Athlete(
        id,
        championshipId,
        fullName,
        canonicalName,
        createdAt,
        now,
        version,
        authorized,
        actorUserId,
        now);
  }

  public static String normalizeName(String rawName) {
    if (rawName == null) throw new InvalidAthleteException();
    StringBuilder result = new StringBuilder();
    boolean pendingSpace = false;
    for (int offset = 0; offset < rawName.length(); ) {
      int codePoint = rawName.codePointAt(offset);
      offset += Character.charCount(codePoint);
      if (Character.isWhitespace(codePoint) || Character.isSpaceChar(codePoint)) {
        if (!result.isEmpty()) pendingSpace = true;
      } else {
        if (pendingSpace) {
          result.append(' ');
          pendingSpace = false;
        }
        result.appendCodePoint(codePoint);
      }
    }
    return result.toString();
  }

  public static String canonicalName(String normalizedName) {
    return normalizedName.toLowerCase(Locale.ROOT);
  }

  public static String normalizeSearchQuery(String rawQuery) {
    if (rawQuery == null) return null;
    String normalized = normalizeName(rawQuery);
    int length = normalized.codePointCount(0, normalized.length());
    if (length < 1 || length > 100) throw new InvalidAthleteQueryException();
    return canonicalName(normalized);
  }

  private static void validateName(String name) {
    int length = name.codePointCount(0, name.length());
    if (length < 2 || length > 120) throw new InvalidAthleteException();
  }
}
