package br.com.squadra.infra.persistence.transaction;

import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import io.quarkus.hibernate.reactive.panache.Panache;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.function.Supplier;

@ApplicationScoped
public class PanacheReactiveUnitOfWork implements ReactiveUnitOfWork {

  @Override
  public <T> Uni<T> withSession(Supplier<Uni<T>> work) {
    return Panache.withSession(work::get);
  }

  @Override
  public <T> Uni<T> withTransaction(Supplier<Uni<T>> work) {
    return Panache.withTransaction(work::get);
  }
}
