package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;

import br.com.squadra.infra.health.ReactivePostgresHealthCheck;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.vertx.RunOnVertxContext;
import io.quarkus.test.vertx.UniAsserter;
import io.vertx.mutiny.pgclient.PgPool;
import jakarta.inject.Inject;
import java.time.Duration;
import org.eclipse.microprofile.health.HealthCheckResponse;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

@QuarkusTest
class ReactivePostgresTest {

  @Inject PgPool pool;

  @Inject Flyway flyway;

  @Test
  @RunOnVertxContext
  void connectsThroughTheReactivePostgresClient(UniAsserter asserter) {
    asserter.assertThat(
        () -> pool.query("SELECT 1 AS result").execute(),
        rows -> assertEquals(1, rows.iterator().next().getInteger("result")));
  }

  @Test
  void reportsReactivePostgresReadiness() {
    var response =
        new ReactivePostgresHealthCheck(pool).call().await().atMost(Duration.ofSeconds(5));

    assertEquals(HealthCheckResponse.Status.UP, response.getStatus());
  }

  @Test
  void appliesOnlyTheTechnicalBootstrapMigration() {
    var appliedMigrations = flyway.info().applied();

    assertEquals(1, appliedMigrations.length);
    assertEquals("001", appliedMigrations[0].getVersion().getVersion());
    assertEquals("bootstrap", appliedMigrations[0].getDescription());
  }
}
