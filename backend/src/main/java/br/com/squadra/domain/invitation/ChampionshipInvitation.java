package br.com.squadra.domain.invitation;

import java.time.Duration;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public record ChampionshipInvitation(
    UUID id,
    UUID championshipId,
    UUID invitedByUserId,
    UUID recipientUserId,
    ChampionshipInvitationStatus status,
    Instant createdAt,
    Instant expiresAt,
    Instant acceptedAt,
    Instant declinedAt,
    Instant revokedAt,
    Instant replacedAt) {

  private static final Duration VALIDITY = Duration.ofDays(7);

  public ChampionshipInvitation {
    Objects.requireNonNull(id, "id is required");
    Objects.requireNonNull(championshipId, "championshipId is required");
    Objects.requireNonNull(invitedByUserId, "invitedByUserId is required");
    Objects.requireNonNull(recipientUserId, "recipientUserId is required");
    Objects.requireNonNull(status, "status is required");
    Objects.requireNonNull(createdAt, "createdAt is required");
    Objects.requireNonNull(expiresAt, "expiresAt is required");

    if (invitedByUserId.equals(recipientUserId)) {
      throw new IllegalArgumentException("inviter cannot be the recipient");
    }
    if (!expiresAt.equals(createdAt.plus(VALIDITY))) {
      throw new IllegalArgumentException(
          "invitation must expire exactly seven days after creation");
    }
    validateTransitionTimestamp(status, createdAt, acceptedAt, declinedAt, revokedAt, replacedAt);
  }

  public static ChampionshipInvitation create(
      UUID id, UUID championshipId, UUID invitedByUserId, UUID recipientUserId, Instant createdAt) {
    return new ChampionshipInvitation(
        id,
        championshipId,
        invitedByUserId,
        recipientUserId,
        ChampionshipInvitationStatus.PENDING,
        createdAt,
        createdAt.plus(VALIDITY),
        null,
        null,
        null,
        null);
  }

  public boolean isExpiredAt(Instant now) {
    Objects.requireNonNull(now, "now is required");
    return !now.isBefore(expiresAt);
  }

  public InvitationListStatus listStatusAt(Instant now) {
    if (status == ChampionshipInvitationStatus.PENDING && isExpiredAt(now)) {
      return InvitationListStatus.EXPIRED;
    }
    return InvitationListStatus.valueOf(status.name());
  }

  public ChampionshipInvitation accept(Instant at) {
    if (status == ChampionshipInvitationStatus.ACCEPTED) {
      return this;
    }
    requirePendingAndUnexpired(at);
    return withStatus(ChampionshipInvitationStatus.ACCEPTED, at);
  }

  public ChampionshipInvitation decline(Instant at) {
    if (status == ChampionshipInvitationStatus.DECLINED) {
      return this;
    }
    requirePendingAndUnexpired(at);
    return withStatus(ChampionshipInvitationStatus.DECLINED, at);
  }

  public ChampionshipInvitation revoke(Instant at) {
    if (status == ChampionshipInvitationStatus.REVOKED) {
      return this;
    }
    requirePendingAndUnexpired(at);
    return withStatus(ChampionshipInvitationStatus.REVOKED, at);
  }

  public ChampionshipInvitation replace(Instant at) {
    if (status == ChampionshipInvitationStatus.REPLACED) {
      return this;
    }
    requirePending();
    return withStatus(ChampionshipInvitationStatus.REPLACED, at);
  }

  private void requirePendingAndUnexpired(Instant at) {
    Objects.requireNonNull(at, "transition time is required");
    if (isExpiredAt(at)) {
      throw new InvalidInvitationTransitionException();
    }
    requirePending();
  }

  private void requirePending() {
    if (status != ChampionshipInvitationStatus.PENDING) {
      throw new InvalidInvitationTransitionException();
    }
  }

  private ChampionshipInvitation withStatus(ChampionshipInvitationStatus next, Instant at) {
    if (at == null || at.isBefore(createdAt)) {
      throw new IllegalArgumentException("transition time cannot precede invitation creation");
    }
    return new ChampionshipInvitation(
        id,
        championshipId,
        invitedByUserId,
        recipientUserId,
        next,
        createdAt,
        expiresAt,
        next == ChampionshipInvitationStatus.ACCEPTED ? at : acceptedAt,
        next == ChampionshipInvitationStatus.DECLINED ? at : declinedAt,
        next == ChampionshipInvitationStatus.REVOKED ? at : revokedAt,
        next == ChampionshipInvitationStatus.REPLACED ? at : replacedAt);
  }

  private static void validateTransitionTimestamp(
      ChampionshipInvitationStatus status,
      Instant createdAt,
      Instant acceptedAt,
      Instant declinedAt,
      Instant revokedAt,
      Instant replacedAt) {
    boolean timestampsMatch =
        switch (status) {
          case PENDING ->
              acceptedAt == null && declinedAt == null && revokedAt == null && replacedAt == null;
          case ACCEPTED ->
              acceptedAt != null
                  && acceptedAt.compareTo(createdAt) >= 0
                  && declinedAt == null
                  && revokedAt == null
                  && replacedAt == null;
          case DECLINED ->
              declinedAt != null
                  && declinedAt.compareTo(createdAt) >= 0
                  && acceptedAt == null
                  && revokedAt == null
                  && replacedAt == null;
          case REVOKED ->
              revokedAt != null
                  && revokedAt.compareTo(createdAt) >= 0
                  && acceptedAt == null
                  && declinedAt == null
                  && replacedAt == null;
          case REPLACED ->
              replacedAt != null
                  && replacedAt.compareTo(createdAt) >= 0
                  && acceptedAt == null
                  && declinedAt == null
                  && revokedAt == null;
        };
    if (!timestampsMatch) {
      throw new IllegalArgumentException("invitation transition timestamp does not match status");
    }
  }
}
