package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

import br.com.squadra.domain.access.BusinessAuditAction;
import br.com.squadra.domain.access.BusinessAuditEvent;
import br.com.squadra.infra.persistence.access.mapper.BusinessAuditEventEntityMapper;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class BusinessAuditAthleteTest {

  @Test
  void athleteAuditStoresChangedFieldsWithoutPersonalNameSnapshots() {
    var event =
        new BusinessAuditEvent(
            UUID.randomUUID(),
            UUID.randomUUID(),
            UUID.randomUUID(),
            UUID.randomUUID(),
            BusinessAuditAction.ATHLETE_UPDATED,
            null,
            null,
            "Correção solicitada pela organização",
            Instant.parse("2026-12-20T12:00:00Z"),
            Set.of("fullName"));
    var entity = BusinessAuditEventEntityMapper.toEntity(event);
    String persistedPayload = entity.beforeAfter.toString();
    assertEquals("ATHLETE", entity.resourceType);
    assertEquals(
        Set.of("fullName"),
        Set.copyOf((java.util.Collection<?>) entity.beforeAfter.get("changedFields")));
    assertFalse(persistedPayload.contains("Correção"));
    assertFalse(persistedPayload.contains("Nome da atleta"));
    assertThrows(
        IllegalArgumentException.class,
        () ->
            new BusinessAuditEvent(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                BusinessAuditAction.ATHLETE_CREATED,
                "Nome indevido",
                null,
                "Cadastro",
                Instant.now(),
                Set.of("fullName")));
  }

  @Test
  void disclosureAuditUsesAthleteResourceAndDoesNotStoreAuthorizationValues() {
    var event =
        new BusinessAuditEvent(
            UUID.randomUUID(),
            UUID.randomUUID(),
            UUID.randomUUID(),
            UUID.randomUUID(),
            BusinessAuditAction.PUBLIC_ROSTER_AUTHORIZATION_GRANTED,
            null,
            null,
            "Autorização adulta confirmada",
            Instant.parse("2026-12-20T12:00:00Z"),
            Set.of("publicRosterAuthorized"));
    var entity = BusinessAuditEventEntityMapper.toEntity(event);
    assertEquals("ATHLETE", entity.resourceType);
    assertEquals("PUBLIC_ROSTER_AUTHORIZATION_GRANTED", entity.action);
    assertEquals(
        Set.of("publicRosterAuthorized"),
        Set.copyOf((java.util.Collection<?>) entity.beforeAfter.get("changedFields")));
    assertFalse(entity.beforeAfter.containsKey("name"));
    assertFalse(entity.beforeAfter.toString().contains("Autorização adulta"));
  }
}
