package br.com.squadra.domain.championship;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

public record Championship(
    UUID id,
    String name,
    String description,
    LocalDate startDate,
    LocalDate endDate,
    String location,
    String timeZone,
    ChampionshipStatus status,
    boolean published,
    Instant createdAt,
    Instant updatedAt,
    long version) {

  public static final String DEFAULT_TIME_ZONE = "America/Sao_Paulo";
  private static final Set<String> IANA_TIME_ZONES = ZoneId.getAvailableZoneIds();

  public Championship {
    Objects.requireNonNull(id, "id is required");
    name = normalizeRequired(name, "name", 120);
    description = normalizeOptional(description, "description", 2_000);
    location = normalizeOptional(location, "location", 255);
    if ((startDate == null) != (endDate == null)) {
      throw new IllegalArgumentException("startDate and endDate must be provided together");
    }
    if (startDate != null && endDate.isBefore(startDate)) {
      throw new IllegalArgumentException("endDate must not precede startDate");
    }
    if (timeZone == null || !IANA_TIME_ZONES.contains(timeZone)) {
      throw new IllegalArgumentException("timeZone must be a valid IANA identifier");
    }
    Objects.requireNonNull(status, "status is required");
    if (status != ChampionshipStatus.DRAFT || published) {
      throw new IllegalArgumentException("new championships must be private drafts");
    }
    Objects.requireNonNull(createdAt, "createdAt is required");
    Objects.requireNonNull(updatedAt, "updatedAt is required");
  }

  public static Championship create(
      String name,
      String description,
      LocalDate startDate,
      LocalDate endDate,
      String location,
      String timeZone,
      Instant now) {
    return new Championship(
        UUID.randomUUID(),
        name,
        description,
        startDate,
        endDate,
        location,
        timeZone == null ? DEFAULT_TIME_ZONE : timeZone,
        ChampionshipStatus.DRAFT,
        false,
        now,
        now,
        0);
  }

  public Championship withMetadata(
      String updatedName,
      String updatedDescription,
      LocalDate updatedStartDate,
      LocalDate updatedEndDate,
      String updatedLocation,
      String updatedTimeZone,
      Instant now) {
    return new Championship(
        id,
        updatedName,
        updatedDescription,
        updatedStartDate,
        updatedEndDate,
        updatedLocation,
        updatedTimeZone,
        status,
        published,
        createdAt,
        now,
        version);
  }

  public Championship withVersion(long updatedVersion) {
    return new Championship(
        id,
        name,
        description,
        startDate,
        endDate,
        location,
        timeZone,
        status,
        published,
        createdAt,
        updatedAt,
        updatedVersion);
  }

  private static String normalizeRequired(String value, String field, int maxLength) {
    if (value == null) {
      throw new IllegalArgumentException(field + " is required");
    }
    String normalized = value.trim();
    if (normalized.isEmpty()) {
      throw new IllegalArgumentException(field + " must not be blank");
    }
    if (normalized.length() > maxLength) {
      throw new IllegalArgumentException(field + " exceeds maximum length of " + maxLength);
    }
    return normalized;
  }

  private static String normalizeOptional(String value, String field, int maxLength) {
    if (value == null) {
      return null;
    }
    String normalized = value.trim();
    if (normalized.isEmpty()) {
      return null;
    }
    if (normalized.length() > maxLength) {
      throw new IllegalArgumentException(field + " exceeds maximum length of " + maxLength);
    }
    return normalized;
  }
}
