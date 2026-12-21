package br.com.squadra.infra.persistence.user.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "users")
public class UserEntity {

  @Id public UUID id;

  @Column(name = "issuer", nullable = false, columnDefinition = "text")
  public String issuer;

  @Column(name = "subject", nullable = false, columnDefinition = "text")
  public String subject;

  @Column(name = "email", columnDefinition = "text")
  public String email;

  @Column(name = "display_name", columnDefinition = "text")
  public String displayName;

  @Column(name = "created_at", nullable = false)
  public Instant createdAt;
}
