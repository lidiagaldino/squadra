package br.com.squadra.application.transaction;

import io.smallrye.mutiny.Uni;
import java.util.function.Supplier;

public interface ReactiveUnitOfWork {

  <T> Uni<T> withSession(Supplier<Uni<T>> work);

  <T> Uni<T> withTransaction(Supplier<Uni<T>> work);
}
