package br.com.squadra.infra.migration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Map;
import org.junit.jupiter.api.Test;

class FlywayMigrationCommandTest {

  @Test
  void requiresJDBCAndMigrationCredentialsWithoutExposingTheirValues() {
    var exception =
        assertThrows(
            IllegalStateException.class,
            () ->
                FlywayMigrationCommand.fromEnvironment(
                    Map.of("DB_JDBC_URL", "jdbc:postgresql://db")));

    assertEquals("Required migration configuration is missing", exception.getMessage());
  }

  @Test
  void configuresFlywayAgainstThePackagedMigrationLocation() {
    var flyway =
        FlywayMigrationCommand.fromEnvironment(
            Map.of(
                "DB_JDBC_URL", "jdbc:postgresql://db.example:5432/squadra?sslmode=verify-full",
                "DB_MIGRATION_USERNAME", "migration-role",
                "DB_MIGRATION_PASSWORD", "synthetic-test-value"));

    assertEquals(
        "jdbc:postgresql://db.example:5432/squadra?sslmode=verify-full",
        flyway.getConfiguration().getUrl());
    assertEquals("migration-role", flyway.getConfiguration().getUser());
    assertTrue(
        flyway.getConfiguration().getLocations()[0].getDescriptor().contains("db/migration"));
  }
}
