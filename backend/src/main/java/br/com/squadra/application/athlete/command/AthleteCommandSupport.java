package br.com.squadra.application.athlete.command;

import br.com.squadra.domain.access.BusinessAuditAction;
import br.com.squadra.domain.access.BusinessAuditEvent;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Set;
import java.util.UUID;

final class AthleteCommandSupport {

  private AthleteCommandSupport() {}

  static Instant now(Clock clock) {
    return clock.instant().truncatedTo(ChronoUnit.MICROS);
  }

  static String justification(String value) {
    if (value == null) throw new IllegalArgumentException("justification is required");
    String normalized = value.strip();
    if (normalized.isEmpty() || normalized.codePointCount(0, normalized.length()) > 500) {
      throw new IllegalArgumentException("justification is invalid");
    }
    return normalized;
  }

  static BusinessAuditEvent event(
      UUID championshipId,
      UUID actorUserId,
      UUID athleteId,
      BusinessAuditAction action,
      Set<String> changedFields,
      String justification,
      Instant occurredAt) {
    return new BusinessAuditEvent(
        UUID.randomUUID(),
        championshipId,
        actorUserId,
        athleteId,
        action,
        null,
        null,
        justification,
        occurredAt,
        changedFields);
  }
}
