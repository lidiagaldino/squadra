package br.com.squadra.application.user.port;

import br.com.squadra.domain.user.User;
import io.smallrye.mutiny.Uni;
import java.util.Optional;
import java.util.UUID;

public interface UserRepository {

  Uni<Optional<User>> findByIssuerAndSubject(String issuer, String subject);

  Uni<Optional<User>> findById(UUID id);

  Uni<Void> insert(User user);
}
