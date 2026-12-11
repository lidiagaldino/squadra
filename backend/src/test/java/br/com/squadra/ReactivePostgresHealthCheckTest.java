package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import br.com.squadra.infra.health.ReactivePostgresHealthCheck;
import io.smallrye.mutiny.Uni;
import io.vertx.mutiny.pgclient.PgPool;
import io.vertx.mutiny.sqlclient.Query;
import io.vertx.mutiny.sqlclient.Row;
import io.vertx.mutiny.sqlclient.RowSet;
import org.eclipse.microprofile.health.HealthCheckResponse;
import org.junit.jupiter.api.Test;

class ReactivePostgresHealthCheckTest {

  @Test
  @SuppressWarnings("unchecked")
  void reportsUpWhenTheReactiveQuerySucceeds() {
    PgPool pool = mock(PgPool.class);
    Query<RowSet<Row>> query = (Query<RowSet<Row>>) mock(Query.class);
    RowSet<Row> rows = mock(RowSet.class);
    when(pool.query("SELECT 1")).thenReturn(query);
    when(query.execute()).thenReturn(Uni.createFrom().item(rows));

    var response = new ReactivePostgresHealthCheck(pool).call().await().indefinitely();

    assertEquals(HealthCheckResponse.Status.UP, response.getStatus());
  }

  @Test
  @SuppressWarnings("unchecked")
  void reportsDownWithoutExposingTheDatabaseFailure() {
    PgPool pool = mock(PgPool.class);
    Query<RowSet<Row>> query = (Query<RowSet<Row>>) mock(Query.class);
    when(pool.query("SELECT 1")).thenReturn(query);
    when(query.execute())
        .thenReturn(Uni.createFrom().failure(new IllegalStateException("connection refused")));

    var response = new ReactivePostgresHealthCheck(pool).call().await().indefinitely();

    assertEquals(HealthCheckResponse.Status.DOWN, response.getStatus());
    assertTrue(response.getData().isEmpty());
  }
}
