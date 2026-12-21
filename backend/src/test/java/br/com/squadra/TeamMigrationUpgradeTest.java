package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;

import io.agroal.api.AgroalDataSource;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.Test;

@QuarkusTest
class TeamMigrationUpgradeTest {

  @Inject Flyway flyway;

  @Inject AgroalDataSource dataSource;

  @Test
  void upgradesPopulatedV009SchemaWithoutLosingChampionshipMembershipGrantOrCategory()
      throws Exception {
    String schema = "team_upgrade_" + UUID.randomUUID().toString().replace("-", "");
    UUID owner = UUID.randomUUID();
    UUID collaborator = UUID.randomUUID();
    UUID championship = UUID.randomUUID();
    UUID category = UUID.randomUUID();
    UUID team = UUID.randomUUID();
    UUID athlete = UUID.randomUUID();
    UUID auditEvent = UUID.randomUUID();

    try {
      Flyway.configure()
          .dataSource(flyway.getConfiguration().getDataSource())
          .schemas(schema)
          .defaultSchema(schema)
          .locations("classpath:db/migration")
          .target(MigrationVersion.fromVersion("9"))
          .load()
          .migrate();

      try (Connection connection = dataSource.getConnection();
          Statement statement = connection.createStatement()) {
        connection.setSchema(schema);
        statement.execute(
            "INSERT INTO users (id,issuer,subject,created_at) VALUES ('"
                + owner
                + "','issuer','owner',now()), ('"
                + collaborator
                + "','issuer','collaborator',now())");
        statement.execute(
            "INSERT INTO championships (id,name,created_at,updated_at) VALUES ('"
                + championship
                + "','Legacy championship',now(),now())");
        statement.execute(
            "INSERT INTO championship_members (championship_id,user_id,role,created_at) VALUES ('"
                + championship
                + "','"
                + owner
                + "','OWNER',now()), ('"
                + championship
                + "','"
                + collaborator
                + "','COLLABORATOR',now())");
        statement.execute(
            "INSERT INTO championship_member_permissions (championship_id,user_id,permission_code) VALUES ('"
                + championship
                + "','"
                + collaborator
                + "','MANAGE_TEAMS')");
        statement.execute(
            "INSERT INTO categories (id,championship_id,name,canonical_name,created_at,updated_at) VALUES ('"
                + category
                + "','"
                + championship
                + "','Adulto','adulto',now(),now())");
        statement.execute(
            "INSERT INTO business_audit_events (id,championship_id,actor_user_id,resource_type,resource_id,action,before_after,justification,occurred_at) VALUES ('"
                + auditEvent
                + "','"
                + championship
                + "','"
                + owner
                + "','CATEGORY','"
                + category
                + "','CATEGORY_CREATED','{\"nameAfter\":\"Adulto\"}'::jsonb,'Legacy category creation',now())");
      }

      Flyway.configure()
          .dataSource(flyway.getConfiguration().getDataSource())
          .schemas(schema)
          .defaultSchema(schema)
          .locations("classpath:db/migration")
          .target(MigrationVersion.fromVersion("11"))
          .load()
          .migrate();

      try (Connection connection = dataSource.getConnection();
          Statement statement = connection.createStatement()) {
        connection.setSchema(schema);
        statement.execute(
            "INSERT INTO teams (id,championship_id,category_id,name,canonical_name,created_at,updated_at) VALUES ('"
                + team
                + "','"
                + championship
                + "','"
                + category
                + "','Legacy team','legacy team',now(),now())");
        statement.execute(
            "INSERT INTO athletes (id,championship_id,full_name,canonical_name,created_at,updated_at) VALUES ('"
                + athlete
                + "','"
                + championship
                + "','Legacy athlete','legacy athlete',now(),now())");
      }

      Flyway.configure()
          .dataSource(flyway.getConfiguration().getDataSource())
          .schemas(schema)
          .defaultSchema(schema)
          .locations("classpath:db/migration")
          .target(MigrationVersion.fromVersion("12"))
          .load()
          .migrate();

      try (Connection connection = dataSource.getConnection();
          Statement statement = connection.createStatement()) {
        connection.setSchema(schema);
        assertEquals(
            1L,
            scalar(
                statement, "SELECT count(*) FROM championships WHERE id='" + championship + "'"));
        assertEquals(
            2L,
            scalar(
                statement,
                "SELECT count(*) FROM championship_members WHERE championship_id='"
                    + championship
                    + "'"));
        assertEquals(
            1L,
            scalar(
                statement,
                "SELECT count(*) FROM championship_member_permissions WHERE championship_id='"
                    + championship
                    + "' AND permission_code='MANAGE_TEAMS'"));
        assertEquals(
            0L,
            scalar(
                statement,
                "SELECT count(*) FROM championship_member_permissions WHERE championship_id='"
                    + championship
                    + "' AND permission_code='MANAGE_ATHLETES'"));
        statement.execute(
            "INSERT INTO championship_member_permissions (championship_id,user_id,permission_code) VALUES ('"
                + championship
                + "','"
                + collaborator
                + "','MANAGE_ATHLETES')");
        assertEquals(
            1L,
            scalar(
                statement,
                "SELECT count(*) FROM championship_member_permissions WHERE championship_id='"
                    + championship
                    + "' AND permission_code='MANAGE_ATHLETES'"));
        assertEquals(
            1L, scalar(statement, "SELECT count(*) FROM categories WHERE id='" + category + "'"));
        assertEquals(
            1L,
            scalar(
                statement,
                "SELECT count(*) FROM business_audit_events WHERE id='" + auditEvent + "'"));
        assertEquals(
            1L,
            scalar(
                statement,
                "SELECT count(*) FROM athletes WHERE id='"
                    + athlete
                    + "' AND championship_id='"
                    + championship
                    + "'"));
        assertEquals(
            1L,
            scalar(
                statement,
                "SELECT count(*) FROM teams WHERE championship_id='" + championship + "'"));
        UUID membership = UUID.randomUUID();
        statement.execute(
            "INSERT INTO team_roster_memberships (id,championship_id,category_id,team_id,athlete_id,shirt_number,associated_at,version) VALUES ('"
                + membership
                + "','"
                + championship
                + "','"
                + category
                + "','"
                + team
                + "','"
                + athlete
                + "',99,now(),0)");
        assertEquals(
            1L,
            scalar(
                statement,
                "SELECT count(*) FROM team_roster_memberships WHERE id='" + membership + "'"));
      }

      Flyway.configure()
          .dataSource(flyway.getConfiguration().getDataSource())
          .schemas(schema)
          .defaultSchema(schema)
          .locations("classpath:db/migration")
          .target(MigrationVersion.fromVersion("13"))
          .load()
          .migrate();

      try (Connection connection = dataSource.getConnection();
          Statement statement = connection.createStatement()) {
        connection.setSchema(schema);
        assertEquals(
            1L,
            scalar(
                statement,
                "SELECT count(*) FROM athletes WHERE id='"
                    + athlete
                    + "' AND public_roster_authorized=false"
                    + " AND public_roster_authorization_changed_by IS NULL"
                    + " AND public_roster_authorization_changed_at IS NULL"));
        assertEquals(
            1L,
            scalar(
                statement,
                "SELECT count(*) FROM business_audit_events WHERE id='" + auditEvent + "'"));
      }
    } finally {
      try (Connection connection = dataSource.getConnection();
          Statement statement = connection.createStatement()) {
        statement.execute("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
      }
    }
  }

  private long scalar(Statement statement, String query) throws Exception {
    try (ResultSet result = statement.executeQuery(query)) {
      result.next();
      return result.getLong(1);
    }
  }
}
