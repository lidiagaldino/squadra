package br.com.squadra.infra.persistence.user.repository;

import br.com.squadra.application.user.UserIdentityConflictException;
import br.com.squadra.application.user.port.UserRepository;
import br.com.squadra.domain.user.User;
import br.com.squadra.infra.persistence.user.mapper.UserEntityMapper;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class PanacheUserRepository implements UserRepository {

  private final PanacheUserEntityRepository entities;

  @Inject
  public PanacheUserRepository(PanacheUserEntityRepository entities) {
    this.entities = entities;
  }

  @Override
  public Uni<Optional<User>> findByIssuerAndSubject(String issuer, String subject) {
    return entities
        .find("issuer = ?1 and subject = ?2", issuer, subject)
        .firstResult()
        .map(UserEntityMapper::toOptionalDomain);
  }

  @Override
  public Uni<Optional<User>> findById(UUID id) {
    return entities.findById(id).map(UserEntityMapper::toOptionalDomain);
  }

  @Override
  public Uni<Void> insert(User user) {
    return entities
        .persistAndFlush(UserEntityMapper.toEntity(user))
        .replaceWithVoid()
        .onFailure(IdentityUniqueConstraint::isViolation)
        .transform(ignored -> new UserIdentityConflictException());
  }
}
