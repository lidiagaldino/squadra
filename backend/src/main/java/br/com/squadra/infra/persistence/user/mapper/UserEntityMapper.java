package br.com.squadra.infra.persistence.user.mapper;

import br.com.squadra.domain.user.User;
import br.com.squadra.infra.persistence.user.entity.UserEntity;
import java.util.Optional;

public final class UserEntityMapper {

  private UserEntityMapper() {}

  public static Optional<User> toOptionalDomain(UserEntity entity) {
    if (entity == null) {
      return Optional.empty();
    }
    return Optional.of(
        new User(
            entity.id,
            entity.issuer,
            entity.subject,
            entity.email,
            entity.displayName,
            entity.createdAt));
  }

  public static UserEntity toEntity(User user) {
    UserEntity entity = new UserEntity();
    entity.id = user.id();
    entity.issuer = user.issuer();
    entity.subject = user.subject();
    entity.email = user.email();
    entity.displayName = user.displayName();
    entity.createdAt = user.createdAt();
    return entity;
  }
}
