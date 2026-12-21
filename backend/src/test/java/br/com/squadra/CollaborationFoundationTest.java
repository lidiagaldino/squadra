package br.com.squadra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import br.com.squadra.application.access.port.AccessAuditEventRepository;
import br.com.squadra.application.transaction.ReactiveUnitOfWork;
import br.com.squadra.domain.access.AccessAuditAction;
import br.com.squadra.domain.access.AccessAuditEvent;
import br.com.squadra.domain.access.AuditedTargetType;
import br.com.squadra.domain.championship.MembershipPermission;
import br.com.squadra.infra.persistence.access.repository.PanacheAccessAuditEventEntityRepository;
import io.quarkus.test.common.QuarkusTestResource;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.oidc.server.OidcWiremockTestResource;
import io.quarkus.test.vertx.RunOnVertxContext;
import io.quarkus.test.vertx.UniAsserter;
import io.smallrye.mutiny.Uni;
import io.vertx.mutiny.pgclient.PgPool;
import io.vertx.mutiny.sqlclient.SqlConnection;
import io.vertx.mutiny.sqlclient.Tuple;
import io.vertx.pgclient.PgException;
import jakarta.inject.Inject;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

@QuarkusTest
@QuarkusTestResource(OidcWiremockTestResource.class)
class CollaborationFoundationTest {

  private static final Duration TIMEOUT = Duration.ofSeconds(5);

  @Inject PgPool pool;

  @Inject ReactiveUnitOfWork unitOfWork;

  @Inject AccessAuditEventRepository auditEvents;

  @Inject PanacheAccessAuditEventEntityRepository auditEntities;

  private UUID ownerId;
  private UUID collaboratorId;
  private UUID championshipId;
  private Instant createdAt;
  private OffsetDateTime databaseCreatedAt;

  @BeforeEach
  void createOwnerFixture() {
    ownerId = UUID.randomUUID();
    collaboratorId = UUID.randomUUID();
    championshipId = UUID.randomUUID();
    createdAt = Instant.parse("2026-12-16T12:00:00Z");
    databaseCreatedAt = createdAt.atOffset(ZoneOffset.UTC);

    pool.preparedQuery("INSERT INTO users (id,issuer,subject,created_at) VALUES ($1,$2,$3,$4)")
        .execute(Tuple.of(ownerId, "https://issuer.example", ownerId.toString(), databaseCreatedAt))
        .await()
        .atMost(TIMEOUT);
    pool.preparedQuery("INSERT INTO users (id,issuer,subject,created_at) VALUES ($1,$2,$3,$4)")
        .execute(
            Tuple.of(
                collaboratorId,
                "https://issuer.example",
                collaboratorId.toString(),
                databaseCreatedAt))
        .await()
        .atMost(TIMEOUT);
    pool.preparedQuery(
            "INSERT INTO championships (id,name,time_zone,status,is_published,created_at,updated_at) "
                + "VALUES ($1,'I02 foundation','America/Sao_Paulo','DRAFT',FALSE,$2,$2)")
        .execute(Tuple.of(championshipId, databaseCreatedAt))
        .await()
        .atMost(TIMEOUT);
    pool.preparedQuery(
            "INSERT INTO championship_members (championship_id,user_id,role,created_at,updated_at) "
                + "VALUES ($1,$2,'OWNER',$3,$3)")
        .execute(Tuple.of(championshipId, ownerId, databaseCreatedAt))
        .await()
        .atMost(TIMEOUT);
  }

  @AfterEach
  void removeFixture() {
    pool.preparedQuery("DELETE FROM championships WHERE id = $1")
        .execute(Tuple.of(championshipId))
        .await()
        .atMost(TIMEOUT);
    pool.preparedQuery("DELETE FROM users WHERE id IN ($1,$2)")
        .execute(Tuple.of(ownerId, collaboratorId))
        .await()
        .atMost(TIMEOUT);
  }

  @Test
  void migrationExposesMembershipVersionAndUpdateTimestamp() {
    var rows =
        pool.preparedQuery(
                "SELECT role, version, created_at, updated_at FROM championship_members "
                    + "WHERE championship_id=$1 AND user_id=$2")
            .execute(Tuple.of(championshipId, ownerId))
            .await()
            .atMost(TIMEOUT);
    var owner = rows.iterator().next();

    assertEquals("OWNER", owner.getString("role"));
    assertEquals(0L, owner.getLong("version"));
    assertEquals(owner.getOffsetDateTime("created_at"), owner.getOffsetDateTime("updated_at"));
  }

  @Test
  void allowsCollaboratorAndOnlyTheApprovedChampionshipScopedPermissions() {
    pool.preparedQuery(
            "INSERT INTO championship_members (championship_id,user_id,role,created_at) "
                + "VALUES ($1,$2,'COLLABORATOR',$3)")
        .execute(Tuple.of(championshipId, collaboratorId, databaseCreatedAt))
        .await()
        .atMost(TIMEOUT);

    pool.preparedQuery(
            "INSERT INTO championship_member_permissions (championship_id,user_id,permission_code) "
                + "VALUES ($1,$2,'EDIT_CHAMPIONSHIP')")
        .execute(Tuple.of(championshipId, collaboratorId))
        .await()
        .atMost(TIMEOUT);

    assertSqlState(
        pool.preparedQuery(
                "INSERT INTO championship_member_permissions (championship_id,user_id,permission_code) "
                    + "VALUES ($1,$2,'EDIT_CHAMPIONSHIP')")
            .execute(Tuple.of(championshipId, ownerId)),
        "23514");
    pool.preparedQuery(
            "INSERT INTO championship_member_permissions (championship_id,user_id,permission_code) "
                + "VALUES ($1,$2,'MANAGE_CATEGORIES')")
        .execute(Tuple.of(championshipId, collaboratorId))
        .await()
        .atMost(TIMEOUT);
    pool.preparedQuery(
            "INSERT INTO championship_member_permissions (championship_id,user_id,permission_code) "
                + "VALUES ($1,$2,'MANAGE_TEAMS')")
        .execute(Tuple.of(championshipId, collaboratorId))
        .await()
        .atMost(TIMEOUT);
    assertSqlState(
        pool.preparedQuery(
                "INSERT INTO championship_member_permissions (championship_id,user_id,permission_code) "
                    + "VALUES ($1,$2,'MANAGE_COURTS')")
            .execute(Tuple.of(championshipId, collaboratorId)),
        "23514");
    assertSqlState(
        pool.preparedQuery(
                "INSERT INTO championship_member_permissions (championship_id,user_id,permission_code) "
                    + "VALUES ($1,$2,'EDIT_CHAMPIONSHIP')")
            .execute(Tuple.of(championshipId, collaboratorId)),
        "23505");
  }

  @Test
  void databaseRejectsOwnerDowngradeRemovalAndAdditionalOwner() {
    assertSqlState(
        pool.preparedQuery(
                "UPDATE championship_members SET role='COLLABORATOR' "
                    + "WHERE championship_id=$1 AND user_id=$2")
            .execute(Tuple.of(championshipId, ownerId)),
        "23514");
    assertSqlState(
        pool.preparedQuery(
                "DELETE FROM championship_members WHERE championship_id=$1 AND user_id=$2")
            .execute(Tuple.of(championshipId, ownerId)),
        "23514");
    assertSqlState(
        pool.preparedQuery(
                "INSERT INTO championship_members (championship_id,user_id,role,created_at) "
                    + "VALUES ($1,$2,'OWNER',$3)")
            .execute(Tuple.of(championshipId, collaboratorId, databaseCreatedAt)),
        "23505");
  }

  @Test
  @RunOnVertxContext
  void auditAppendUsesReactiveTransactionAndRollsBackWithTheMutation(UniAsserter asserter) {
    var event =
        new AccessAuditEvent(
            UUID.randomUUID(),
            championshipId,
            ownerId,
            AccessAuditAction.PERMISSION_GRANTED,
            AuditedTargetType.MEMBERSHIP,
            collaboratorId,
            Set.of(),
            Set.of(MembershipPermission.EDIT_CHAMPIONSHIP),
            "Approval recorded",
            createdAt);

    asserter.assertFailedWith(
        () ->
            unitOfWork.withTransaction(() ->
                auditEvents
                    .append(event)
                    .chain(() -> auditEntities.findById(event.id()))
                    .invoke(entity -> {
                      assertNotNull(entity);
                      assertEquals("PERMISSION_GRANTED", entity.action);
                      assertEquals(
                          "EDIT_CHAMPIONSHIP", entity.permissionChanges.get("after").getFirst());
                    })
                    .chain(() ->
                        Uni.createFrom()
                            .<Long>failure(
                                new IllegalStateException("forced transaction rollback")))),
        IllegalStateException.class);
    asserter.assertEquals(() -> countAuditEventReactive(event.id()), 0L);
  }

  @Test
  void databaseRejectsAuditUpdatesAndDeletesAndRequiresJustification() {
    UUID eventId = UUID.randomUUID();
    assertSqlState(
        pool.withTransaction(connection ->
            insertInvitationAudit(connection, eventId)
                .chain(() ->
                    connection
                        .preparedQuery(
                            "UPDATE access_audit_events SET action='INVITATION_CANCELLED' WHERE id=$1")
                        .execute(Tuple.of(eventId)))
                .replaceWithVoid()),
        "55000");

    assertSqlState(pool.query("TRUNCATE TABLE access_audit_events").execute(), "55000");

    assertSqlState(
        pool.withTransaction(connection ->
            insertInvitationAudit(connection, eventId)
                .chain(() ->
                    connection
                        .preparedQuery("DELETE FROM access_audit_events WHERE id=$1")
                        .execute(Tuple.of(eventId)))
                .replaceWithVoid()),
        "55000");

    assertSqlState(
        pool.preparedQuery(
                "INSERT INTO access_audit_events "
                    + "(id,championship_id,actor_user_id,action,target_type,target_id,occurred_at) "
                    + "VALUES ($1,$2,$3,'PERMISSION_GRANTED','MEMBERSHIP',$4,$5)")
            .execute(
                Tuple.of(
                    UUID.randomUUID(), championshipId, ownerId, collaboratorId, databaseCreatedAt)),
        "23514");
    assertEquals(0L, countAuditEvent(eventId));
  }

  private Uni<?> insertInvitationAudit(SqlConnection connection, UUID id) {
    return connection
        .preparedQuery(
            "INSERT INTO access_audit_events "
                + "(id,championship_id,actor_user_id,action,target_type,target_id,occurred_at) "
                + "VALUES ($1,$2,$3,'INVITATION_CREATED','INVITATION',$4,$5)")
        .execute(Tuple.of(id, championshipId, ownerId, UUID.randomUUID(), databaseCreatedAt));
  }

  private long countAuditEvent(UUID id) {
    var rows =
        pool.preparedQuery("SELECT count(*) AS total FROM access_audit_events WHERE id=$1")
            .execute(Tuple.of(id))
            .await()
            .atMost(TIMEOUT);
    return rows.iterator().next().getLong("total");
  }

  private Uni<Long> countAuditEventReactive(UUID id) {
    return pool.preparedQuery("SELECT count(*) AS total FROM access_audit_events WHERE id=$1")
        .execute(Tuple.of(id))
        .map(rows -> rows.iterator().next().getLong("total"));
  }

  private void assertSqlState(Uni<?> operation, String sqlState) {
    Throwable failure =
        assertThrows(RuntimeException.class, () -> operation.await().atMost(TIMEOUT));
    Throwable cause = failure;
    while (cause != null && !(cause instanceof PgException)) {
      cause = cause.getCause();
    }
    assertTrue(cause instanceof PgException, failure.getClass().getName());
    assertEquals(sqlState, ((PgException) cause).getCode());
  }
}
