package br.com.squadra.infra.persistence.invitation.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "championship_invitations")
public class ChampionshipInvitationEntity {

  @Id public UUID id;

  @Column(name = "championship_id", nullable = false)
  public UUID championshipId;

  @Column(name = "invited_by_user_id", nullable = false)
  public UUID invitedByUserId;

  @Column(name = "recipient_user_id", nullable = false)
  public UUID recipientUserId;

  @Column(nullable = false, length = 16)
  public String status;

  @Column(name = "created_at", nullable = false)
  public Instant createdAt;

  @Column(name = "expires_at", nullable = false)
  public Instant expiresAt;

  @Column(name = "accepted_at")
  public Instant acceptedAt;

  @Column(name = "declined_at")
  public Instant declinedAt;

  @Column(name = "revoked_at")
  public Instant revokedAt;

  @Column(name = "replaced_at")
  public Instant replacedAt;
}
