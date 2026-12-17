package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import br.com.squadra.domain.access.AccessAuditAction;
import br.com.squadra.domain.access.AccessAuditEvent;
import br.com.squadra.domain.access.AuditedTargetType;
import br.com.squadra.domain.championship.MembershipPermission;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AccessAuditEventTest {

  private static final Instant NOW = Instant.parse("2026-12-16T12:00:00Z");

  @Test
  void normalizesRequiredJustificationAndDefensivelyCopiesPermissionChanges() {
    var before = new HashSet<MembershipPermission>();
    var after = new HashSet<>(Set.of(MembershipPermission.EDIT_CHAMPIONSHIP));

    var event =
        event(
            AccessAuditAction.PERMISSION_GRANTED,
            AuditedTargetType.MEMBERSHIP,
            before,
            after,
            "  Aprovado pela proprietária  ");

    before.add(MembershipPermission.EDIT_CHAMPIONSHIP);
    after.clear();

    assertEquals("Aprovado pela proprietária", event.justification());
    assertEquals(Set.of(), event.permissionsBefore());
    assertEquals(Set.of(MembershipPermission.EDIT_CHAMPIONSHIP), event.permissionsAfter());
  }

  @Test
  void permitsInvitationAuditWithoutJustificationOrPermissionChanges() {
    var event =
        event(
            AccessAuditAction.INVITATION_ACCEPTED,
            AuditedTargetType.INVITATION,
            Set.of(),
            Set.of(),
            null);

    assertEquals(null, event.justification());
    assertEquals(AuditedTargetType.INVITATION, event.targetType());
  }

  @Test
  void validatesJustificationForSensitiveActions() {
    assertThrows(
        IllegalArgumentException.class,
        () ->
            event(
                AccessAuditAction.PERMISSION_GRANTED,
                AuditedTargetType.MEMBERSHIP,
                Set.of(),
                Set.of(MembershipPermission.EDIT_CHAMPIONSHIP),
                null));
    assertThrows(
        IllegalArgumentException.class,
        () ->
            event(
                AccessAuditAction.MEMBER_REMOVED,
                AuditedTargetType.MEMBERSHIP,
                Set.of(),
                Set.of(),
                "  "));
    assertThrows(
        IllegalArgumentException.class,
        () ->
            event(
                AccessAuditAction.PERMISSION_REVOKED,
                AuditedTargetType.MEMBERSHIP,
                Set.of(MembershipPermission.EDIT_CHAMPIONSHIP),
                Set.of(),
                "r".repeat(501)));

    var maxLength =
        event(
            AccessAuditAction.MEMBER_REMOVED,
            AuditedTargetType.MEMBERSHIP,
            Set.of(MembershipPermission.EDIT_CHAMPIONSHIP),
            Set.of(),
            "r".repeat(500));
    assertEquals(500, maxLength.justification().length());
  }

  @Test
  void rejectsInvalidTargetAndPermissionDeltas() {
    assertThrows(
        IllegalArgumentException.class,
        () ->
            event(
                AccessAuditAction.INVITATION_CREATED,
                AuditedTargetType.MEMBERSHIP,
                Set.of(),
                Set.of(),
                null));
    assertThrows(
        IllegalArgumentException.class,
        () ->
            event(
                AccessAuditAction.PERMISSION_GRANTED,
                AuditedTargetType.MEMBERSHIP,
                Set.of(),
                Set.of(),
                "reason"));
    assertThrows(
        IllegalArgumentException.class,
        () ->
            event(
                AccessAuditAction.PERMISSION_REVOKED,
                AuditedTargetType.MEMBERSHIP,
                Set.of(),
                Set.of(),
                "reason"));
    assertThrows(
        IllegalArgumentException.class,
        () ->
            event(
                AccessAuditAction.INVITATION_DECLINED,
                AuditedTargetType.INVITATION,
                Set.of(),
                Set.of(MembershipPermission.EDIT_CHAMPIONSHIP),
                null));
    assertThrows(
        IllegalArgumentException.class,
        () ->
            event(
                AccessAuditAction.MEMBER_REMOVED,
                AuditedTargetType.MEMBERSHIP,
                Set.of(),
                Set.of(MembershipPermission.EDIT_CHAMPIONSHIP),
                "reason"));
  }

  private AccessAuditEvent event(
      AccessAuditAction action,
      AuditedTargetType targetType,
      Set<MembershipPermission> before,
      Set<MembershipPermission> after,
      String justification) {
    return new AccessAuditEvent(
        UUID.randomUUID(),
        UUID.randomUUID(),
        UUID.randomUUID(),
        action,
        targetType,
        UUID.randomUUID(),
        before,
        after,
        justification,
        NOW);
  }
}
