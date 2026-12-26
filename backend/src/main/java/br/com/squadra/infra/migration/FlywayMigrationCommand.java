package br.com.squadra.infra.migration;

import java.util.Map;
import org.flywaydb.core.Flyway;

/** One-shot Flyway entrypoint used by the protected staging migration job. */
public final class FlywayMigrationCommand {

  private static final String MIGRATION_LOCATION = "classpath:db/migration";

  private FlywayMigrationCommand() {}

  public static void main(String[] args) {
    int migrationsApplied = migrate(fromEnvironment(System.getenv()));
    System.out.printf("Flyway migrations applied: %d%n", migrationsApplied);
  }

  static Flyway fromEnvironment(Map<String, String> environment) {
    String jdbcUrl = required(environment, "DB_JDBC_URL");
    String username = required(environment, "DB_MIGRATION_USERNAME");
    String password = required(environment, "DB_MIGRATION_PASSWORD");

    return Flyway.configure()
        .dataSource(jdbcUrl, username, password)
        .locations(MIGRATION_LOCATION)
        .load();
  }

  static int migrate(Flyway flyway) {
    return flyway.migrate().migrationsExecuted;
  }

  private static String required(Map<String, String> environment, String name) {
    String value = environment.get(name);
    if (value == null || value.isBlank()) {
      throw new IllegalStateException("Required migration configuration is missing");
    }
    return value;
  }
}
