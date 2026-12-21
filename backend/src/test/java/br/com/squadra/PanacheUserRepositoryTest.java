package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import br.com.squadra.application.user.UserIdentityConflictException;
import br.com.squadra.domain.user.User;
import br.com.squadra.infra.persistence.user.entity.UserEntity;
import br.com.squadra.infra.persistence.user.mapper.UserEntityMapper;
import br.com.squadra.infra.persistence.user.repository.PanacheUserEntityRepository;
import br.com.squadra.infra.persistence.user.repository.PanacheUserRepository;
import io.quarkus.hibernate.reactive.panache.PanacheQuery;
import io.smallrye.mutiny.Uni;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.Test;

class PanacheUserRepositoryTest {

  private static final String ISSUER = "https://issuer.example/";
  private static final String SUBJECT = "provider|subject";

  @Test
  void findsAndMapsExistingUsersThroughPanache() {
    PanacheUserEntityRepository entities = mock(PanacheUserEntityRepository.class);
    PanacheQuery<UserEntity> query = mock(PanacheQuery.class);
    UserEntity entity = entity();
    when(entities.find(eq("issuer = ?1 and subject = ?2"), eq(ISSUER), eq(SUBJECT)))
        .thenReturn(query);
    when(query.firstResult()).thenReturn(Uni.createFrom().item(entity));

    Optional<User> found =
        new PanacheUserRepository(entities)
            .findByIssuerAndSubject(ISSUER, SUBJECT)
            .await()
            .indefinitely();

    assertTrue(found.isPresent());
    assertEquals(entity.id, found.orElseThrow().id());
    assertEquals(entity.email, found.orElseThrow().email());
  }

  @Test
  void returnsAnEmptyOptionalWhenPanacheFindsNoRow() {
    PanacheUserEntityRepository entities = mock(PanacheUserEntityRepository.class);
    PanacheQuery<UserEntity> query = mock(PanacheQuery.class);
    when(entities.find(eq("issuer = ?1 and subject = ?2"), eq(ISSUER), eq(SUBJECT)))
        .thenReturn(query);
    when(query.firstResult()).thenReturn(Uni.createFrom().nullItem());

    Optional<User> found =
        new PanacheUserRepository(entities)
            .findByIssuerAndSubject(ISSUER, SUBJECT)
            .await()
            .indefinitely();

    assertTrue(found.isEmpty());
  }

  @Test
  void persistsUsersAndMapsOnlyTheIdentityConstraintConflict() {
    PanacheUserEntityRepository entities = mock(PanacheUserEntityRepository.class);
    PanacheUserRepository repository = new PanacheUserRepository(entities);
    UserEntity expected = UserEntityMapper.toEntity(user());
    when(entities.persistAndFlush(any(UserEntity.class)))
        .thenReturn(Uni.createFrom().item(expected));

    repository.insert(user()).await().indefinitely();

    var uniqueViolation =
        new ConstraintViolationException(
            "duplicate identity",
            new java.sql.SQLException("duplicate", "23505"),
            "uq_users_issuer_subject");
    when(entities.persistAndFlush(any(UserEntity.class)))
        .thenReturn(Uni.createFrom().failure(uniqueViolation));

    Throwable failure =
        org.junit.jupiter.api.Assertions.assertThrows(
            RuntimeException.class, () -> repository.insert(user()).await().indefinitely());
    assertInstanceOf(UserIdentityConflictException.class, failure);
  }

  @Test
  void mapsUserFieldsInBothDirectionsAndSupportsNoResult() {
    User user = user();
    UserEntity entity = UserEntityMapper.toEntity(user);

    assertEquals(user.id(), entity.id);
    assertEquals(user.issuer(), entity.issuer);
    assertEquals(user.subject(), entity.subject);
    assertEquals(user.email(), entity.email);
    assertEquals(user.displayName(), entity.displayName);
    assertEquals(user.createdAt(), entity.createdAt);
    assertEquals(user, UserEntityMapper.toOptionalDomain(entity).orElseThrow());
    assertTrue(UserEntityMapper.toOptionalDomain(null).isEmpty());
  }

  private static UserEntity entity() {
    return UserEntityMapper.toEntity(user());
  }

  private static User user() {
    return new User(
        UUID.randomUUID(),
        ISSUER,
        SUBJECT,
        "organizer@example.test",
        "Organizer",
        Instant.parse("2026-01-01T00:00:00Z"));
  }
}
