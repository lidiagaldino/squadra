package br.com.squadra.resources.v1.user.response;

import br.com.squadra.domain.user.User;
import java.time.Instant;
import java.util.UUID;

public record CurrentUserResponse(UUID id, String email, String displayName, Instant createdAt) {

  public static CurrentUserResponse from(User user) {
    return new CurrentUserResponse(user.id(), user.email(), user.displayName(), user.createdAt());
  }
}
