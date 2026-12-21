package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;

import br.com.squadra.infra.health.ReactivePostgresHealthCheck;
import io.quarkus.test.common.QuarkusTestResource;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.oidc.server.OidcWiremockTestResource;
import io.quarkus.test.vertx.RunOnVertxContext;
import io.quarkus.test.vertx.UniAsserter;
import io.vertx.mutiny.pgclient.PgPool;
import jakarta.inject.Inject;
import java.time.Duration;
import org.eclipse.microprofile.health.HealthCheckResponse;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

@QuarkusTest
@QuarkusTestResource(OidcWiremockTestResource.class)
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
  void appliesIncrementalFoundationAndAthletePublicAuthorizationMigrations() {
    var appliedMigrations = flyway.info().applied();

    assertEquals(13, appliedMigrations.length);
    assertEquals("001", appliedMigrations[0].getVersion().getVersion());
    assertEquals("bootstrap", appliedMigrations[0].getDescription());
    assertEquals("002", appliedMigrations[1].getVersion().getVersion());
    assertEquals("create users", appliedMigrations[1].getDescription());
    assertEquals("003", appliedMigrations[2].getVersion().getVersion());
    assertEquals("create championships", appliedMigrations[2].getDescription());
    assertEquals("004", appliedMigrations[3].getVersion().getVersion());
    assertEquals("create championship members", appliedMigrations[3].getDescription());
    assertEquals("005", appliedMigrations[4].getVersion().getVersion());
    assertEquals("add championship listing indexes", appliedMigrations[4].getDescription());
    assertEquals("006", appliedMigrations[5].getVersion().getVersion());
    assertEquals("add championship version", appliedMigrations[5].getDescription());
    assertEquals("007", appliedMigrations[6].getVersion().getVersion());
    assertEquals("collaboration foundation", appliedMigrations[6].getDescription());
    assertEquals("008", appliedMigrations[7].getVersion().getVersion());
    assertEquals("create championship invitations", appliedMigrations[7].getDescription());
    assertEquals("009", appliedMigrations[8].getVersion().getVersion());
    assertEquals("create categories and business audit", appliedMigrations[8].getDescription());
    assertEquals("010", appliedMigrations[9].getVersion().getVersion());
    assertEquals("create teams", appliedMigrations[9].getDescription());
    assertEquals("011", appliedMigrations[10].getVersion().getVersion());
    assertEquals("create athletes", appliedMigrations[10].getDescription());
    assertEquals("012", appliedMigrations[11].getVersion().getVersion());
    assertEquals("create team roster memberships", appliedMigrations[11].getDescription());
    assertEquals("013", appliedMigrations[12].getVersion().getVersion());
    assertEquals(
        "add athlete public disclosure authorization", appliedMigrations[12].getDescription());
  }
}
