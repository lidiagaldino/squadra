package br.com.squadra.domain.category;

import java.time.Instant;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;

public record Category(
    UUID id,
    UUID championshipId,
    String name,
    String canonicalName,
    Instant createdAt,
    Instant updatedAt,
    long version,
    long teamCount) {

  public Category(
      UUID id,
      UUID championshipId,
      String name,
      String canonicalName,
      Instant createdAt,
      Instant updatedAt,
      long version) {
    this(id, championshipId, name, canonicalName, createdAt, updatedAt, version, 0);
  }

  public Category {
    Objects.requireNonNull(id, "id is required");
    Objects.requireNonNull(championshipId, "championshipId is required");
    Objects.requireNonNull(name, "name is required");
    Objects.requireNonNull(canonicalName, "canonicalName is required");
    Objects.requireNonNull(createdAt, "createdAt is required");
    Objects.requireNonNull(updatedAt, "updatedAt is required");
    if (!normalizeName(name).equals(name) || !canonicalName(name).equals(canonicalName)) {
      throw new IllegalArgumentException("category names must be normalized");
    }
    validateName(name);
    if (updatedAt.isBefore(createdAt)) {
      throw new IllegalArgumentException("updatedAt cannot precede createdAt");
    }
    if (version < 0) {
      throw new IllegalArgumentException("version cannot be negative");
    }
    if (teamCount < 0) throw new IllegalArgumentException("teamCount cannot be negative");
  }

  public static Category create(UUID id, UUID championshipId, String rawName, Instant now) {
    String name = normalizeName(rawName);
    validateName(name);
    return new Category(id, championshipId, name, canonicalName(name), now, now, 0);
  }

  public Category rename(String rawName, Instant now) {
    String normalized = normalizeName(rawName);
    validateName(normalized);
    return new Category(
        id,
        championshipId,
        normalized,
        canonicalName(normalized),
        createdAt,
        now,
        version,
        teamCount);
  }

  public Category withVersion(long updatedVersion) {
    return new Category(
        id, championshipId, name, canonicalName, createdAt, updatedAt, updatedVersion, teamCount);
  }

  public Category withTeamCount(long updatedTeamCount) {
    return new Category(
        id, championshipId, name, canonicalName, createdAt, updatedAt, version, updatedTeamCount);
  }

  public static String normalizeName(String rawName) {
    if (rawName == null) {
      throw new InvalidCategoryException();
    }
    return collapseWhitespace(rawName);
  }

  public static String canonicalName(String normalizedName) {
    return normalizedName.toLowerCase(Locale.ROOT);
  }

  public static String normalizeSearchQuery(String rawQuery) {
    if (rawQuery == null) {
      return null;
    }
    String normalized = collapseWhitespace(rawQuery);
    int length = normalized.codePointCount(0, normalized.length());
    if (length < 1 || length > 100) {
      throw new InvalidCategoryQueryException();
    }
    return canonicalName(normalized);
  }

  private static String collapseWhitespace(String value) {
    StringBuilder result = new StringBuilder();
    boolean pendingSpace = false;
    for (int offset = 0; offset < value.length(); ) {
      int codePoint = value.codePointAt(offset);
      offset += Character.charCount(codePoint);
      if (Character.isWhitespace(codePoint) || Character.isSpaceChar(codePoint)) {
        if (!result.isEmpty()) {
          pendingSpace = true;
        }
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

  private static void validateName(String name) {
    int length = name.codePointCount(0, name.length());
    if (length < 2 || length > 60) {
      throw new InvalidCategoryException();
    }
  }
}
