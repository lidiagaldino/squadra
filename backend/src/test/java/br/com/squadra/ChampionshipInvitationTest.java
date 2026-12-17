package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;

import br.com.squadra.domain.invitation.ChampionshipInvitation;
import br.com.squadra.domain.invitation.ChampionshipInvitationStatus;
import br.com.squadra.domain.invitation.InvalidInvitationTransitionException;
import br.com.squadra.domain.invitation.InvitationListStatus;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ChampionshipInvitationTest {

  private static final Instant CREATED_AT = Instant.parse("2026-12-01T12:00:00Z");
  private static final UUID CHAMPIONSHIP_ID = UUID.randomUUID();
  private static final UUID OWNER_ID = UUID.randomUUID();
  private static final UUID RECIPIENT_ID = UUID.randomUUID();

  @Test
  void createsInvitationWithSevenDayValidityAndDerivedExpiration() {
    var invitation = create();

    assertEquals(CREATED_AT.plus(Duration.ofDays(7)), invitation.expiresAt());
    assertEquals(
        InvitationListStatus.PENDING,
        invitation.listStatusAt(invitation.expiresAt().minusNanos(1)));
    assertEquals(InvitationListStatus.EXPIRED, invitation.listStatusAt(invitation.expiresAt()));
    assertEquals(ChampionshipInvitationStatus.PENDING, invitation.status());
  }

  @Test
  void transitionsInvitationAndMakesSameCompletedActionIdempotent() {
    var invitation = create();
    Instant acceptedAt = CREATED_AT.plusSeconds(60);

    var accepted = invitation.accept(acceptedAt);

    assertNotSame(invitation, accepted);
    assertEquals(ChampionshipInvitationStatus.ACCEPTED, accepted.status());
    assertEquals(acceptedAt, accepted.acceptedAt());
    assertSame(accepted, accepted.accept(acceptedAt.plusSeconds(30)));
  }

  @Test
  void rejectsIncompatibleOrExpiredTransitionsButAllowsReissuingAnExpiredPendingInvite() {
    var invitation = create();

    assertThrows(
        InvalidInvitationTransitionException.class,
        () -> invitation.accept(invitation.expiresAt()));
    assertThrows(
        InvalidInvitationTransitionException.class,
        () -> invitation.decline(invitation.expiresAt()));
    assertThrows(
        InvalidInvitationTransitionException.class,
        () -> invitation.revoke(invitation.expiresAt()));
    assertThrows(
        InvalidInvitationTransitionException.class,
        () -> invitation.accept(CREATED_AT.plusSeconds(10)).decline(CREATED_AT.plusSeconds(20)));
    assertEquals(
        ChampionshipInvitationStatus.REPLACED, invitation.replace(invitation.expiresAt()).status());
  }

  @Test
  void rejectsInconsistentIdentityValidityAndTransitionTimestamps() {
    assertThrows(
        IllegalArgumentException.class,
        () ->
            ChampionshipInvitation.create(
                UUID.randomUUID(), CHAMPIONSHIP_ID, OWNER_ID, OWNER_ID, CREATED_AT));
    var pending = create();
    assertThrows(
        IllegalArgumentException.class,
        () ->
            new ChampionshipInvitation(
                pending.id(),
                pending.championshipId(),
                pending.invitedByUserId(),
                pending.recipientUserId(),
                ChampionshipInvitationStatus.ACCEPTED,
                pending.createdAt(),
                pending.expiresAt(),
                null,
                null,
                null,
                null));
  }

  private ChampionshipInvitation create() {
    return ChampionshipInvitation.create(
        UUID.randomUUID(), CHAMPIONSHIP_ID, OWNER_ID, RECIPIENT_ID, CREATED_AT);
  }
}
