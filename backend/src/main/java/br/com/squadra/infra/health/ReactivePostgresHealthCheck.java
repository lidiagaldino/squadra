package br.com.squadra.infra.health;

import io.smallrye.health.api.AsyncHealthCheck;
import io.smallrye.mutiny.Uni;
import io.vertx.mutiny.pgclient.PgPool;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.eclipse.microprofile.health.HealthCheckResponse;
import org.eclipse.microprofile.health.Readiness;

@Readiness
@ApplicationScoped
public class ReactivePostgresHealthCheck implements AsyncHealthCheck {

  private final PgPool pool;

  @Inject
  public ReactivePostgresHealthCheck(PgPool pool) {
    this.pool = pool;
  }

  @Override
  public Uni<HealthCheckResponse> call() {
    return pool.query("SELECT 1")
        .execute()
        .map(rows -> HealthCheckResponse.named("reactive-postgresql").up().build())
        .onFailure()
        .recoverWithItem(
            failure -> HealthCheckResponse.named("reactive-postgresql").down().build());
  }
}
