package br.com.squadra.application.user;

import br.com.squadra.domain.user.User;
import io.smallrye.mutiny.Uni;
import java.util.Optional;

public interface UserRepository {

  Uni<Optional<User>> findByIssuerAndSubject(String issuer, String subject);

  Uni<Void> insert(User user);
}
