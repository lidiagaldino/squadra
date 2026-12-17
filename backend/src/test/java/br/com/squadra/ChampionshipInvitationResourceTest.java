package br.com.squadra;

import static io.restassured.RestAssured.given;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import io.quarkus.test.common.QuarkusTestResource;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.TestProfile;
import io.quarkus.test.oidc.server.OidcWiremockTestResource;
import io.restassured.http.ContentType;
import io.restassured.response.Response;
import io.smallrye.jwt.build.Jwt;
import io.vertx.mutiny.pgclient.PgPool;
import io.vertx.mutiny.sqlclient.Tuple;
import io.vertx.pgclient.PgException;
import jakarta.inject.Inject;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;

@QuarkusTest
@TestProfile(InvitationTestProfile.class)
@QuarkusTestResource(OidcWiremockTestResource.class)
class ChampionshipInvitationResourceTest {

  private static final String ISSUER = "https://server.example.com";
  private static final String AUDIENCE = "https://service.example.com";
  private static final Duration TIMEOUT = Duration.ofSeconds(10);

  @Inject PgPool pool;

  @Test
  void ownerCreatesAndListsInvitationWithSevenDayExpirationAndIneligibleTargetsAreSanitized() {
    var owner = provision("invite-owner");
    var recipient = provision("invite-recipient");
    var member = provision("invite-existing-member");
    var championship = createChampionship(owner.token());
    addMember(championship, member.userId(), "COLLABORATOR");

    Response created = invite(owner.token(), championship, recipient.userId());

    created
        .then()
        .statusCode(201)
        .contentType(ContentType.JSON)
        .header("Cache-Control", "no-store")
        .body("recipientUserId", org.hamcrest.Matchers.equalTo(recipient.userId().toString()))
        .body("status", org.hamcrest.Matchers.equalTo("PENDING"));
    Instant createdAt = Instant.parse(created.jsonPath().getString("createdAt"));
    Instant expiresAt = Instant.parse(created.jsonPath().getString("expiresAt"));
    assertEquals(Duration.ofDays(7), Duration.between(createdAt, expiresAt));

    sentInvitations(owner.token(), championship)
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(1))
        .body("items[0].status", org.hamcrest.Matchers.equalTo("PENDING"))
        .body(
            "items[0].recipientUserId",
            org.hamcrest.Matchers.equalTo(recipient.userId().toString()));
    assertProblem(invite(owner.token(), championship, owner.userId()), 422);
    assertProblem(invite(owner.token(), championship, member.userId()), 422);
    assertProblem(invite(owner.token(), championship, UUID.randomUUID()), 422);
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM championship_invitations WHERE championship_id=$1",
            Tuple.of(championship)));
    assertEquals(1L, auditCount(championship, "INVITATION_CREATED"));
  }

  @Test
  void onlyOwnerCanCreateListAndCancelInvitationsAndUnauthenticatedCallsAreRejected() {
    var owner = provision("invite-auth-owner");
    var collaborator = provision("invite-auth-collaborator");
    var recipient = provision("invite-auth-recipient");
    var championship = createChampionship(owner.token());
    addMember(championship, collaborator.userId(), "COLLABORATOR");
    var invitation =
        invite(owner.token(), championship, recipient.userId()).jsonPath().getString("id");

    assertProblem(invite(collaborator.token(), championship, UUID.randomUUID()), 403);
    assertProblem(sentInvitations(collaborator.token(), championship), 403);
    assertProblem(cancel(collaborator.token(), championship, UUID.fromString(invitation)), 403);
    assertProblem(invite(owner.token(), UUID.randomUUID(), recipient.userId()), 404);
    given().when().get("/api/v1/me/invitations").then().statusCode(401);
    given().when().post("/api/v1/me/invitations/" + invitation + "/accept").then().statusCode(401);

    cancel(owner.token(), championship, UUID.fromString(invitation)).then().statusCode(204);
    cancel(owner.token(), championship, UUID.fromString(invitation)).then().statusCode(204);
    assertProblem(accept(recipient.token(), UUID.fromString(invitation)), 409);
    assertEquals(1L, auditCount(championship, "INVITATION_CANCELLED"));
  }

  @Test
  void recipientCanListOnlyOwnInvitationsAndAcceptanceIsAtomicReadOnlyAndIdempotent() {
    var owner = provision("invite-accept-owner");
    var recipient = provision("invite-accept-recipient");
    var unrelated = provision("invite-accept-unrelated");
    var championship = createChampionship(owner.token());
    var invitation =
        UUID.fromString(
            invite(owner.token(), championship, recipient.userId()).jsonPath().getString("id"));

    receivedInvitations(recipient.token())
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(1))
        .body("items[0].championshipId", org.hamcrest.Matchers.equalTo(championship.toString()))
        .body(
            "items[0].championshipName",
            org.hamcrest.Matchers.equalTo("Invitation integration cup"));
    receivedInvitations(unrelated.token())
        .then()
        .statusCode(200)
        .body("items", org.hamcrest.Matchers.empty());
    assertProblem(accept(unrelated.token(), invitation), 404);

    accept(recipient.token(), invitation)
        .then()
        .statusCode(200)
        .body("status", org.hamcrest.Matchers.equalTo("ACCEPTED"));
    accept(recipient.token(), invitation)
        .then()
        .statusCode(200)
        .body("status", org.hamcrest.Matchers.equalTo("ACCEPTED"));

    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM championship_members WHERE championship_id=$1 AND user_id=$2 AND role='COLLABORATOR'",
            Tuple.of(championship, recipient.userId())));
    assertEquals(
        0L,
        count(
            "SELECT count(*) FROM championship_member_permissions WHERE championship_id=$1 AND user_id=$2",
            Tuple.of(championship, recipient.userId())));
    assertEquals(1L, auditCount(championship, "INVITATION_ACCEPTED"));
    getChampionship(recipient.token(), championship)
        .then()
        .statusCode(200)
        .body("membershipRole", org.hamcrest.Matchers.equalTo("COLLABORATOR"))
        .body("effectivePermissions", org.hamcrest.Matchers.equalTo(List.of("READ_CHAMPIONSHIP")));
    patchChampionship(recipient.token(), championship)
        .then()
        .statusCode(403)
        .contentType("application/problem+json");
    assertProblem(decline(recipient.token(), invitation), 409);
  }

  @Test
  void declineAndReissueAreIdempotentAndPreserveLifecycleAudit() {
    var owner = provision("invite-reissue-owner");
    var recipient = provision("invite-reissue-recipient");
    var championship = createChampionship(owner.token());
    UUID firstId =
        UUID.fromString(
            invite(owner.token(), championship, recipient.userId()).jsonPath().getString("id"));

    decline(recipient.token(), firstId).then().statusCode(204);
    decline(recipient.token(), firstId).then().statusCode(204);
    assertProblem(accept(recipient.token(), firstId), 409);

    UUID secondId =
        UUID.fromString(
            invite(owner.token(), championship, recipient.userId()).jsonPath().getString("id"));
    UUID thirdId =
        UUID.fromString(
            invite(owner.token(), championship, recipient.userId()).jsonPath().getString("id"));

    assertFalse(secondId.equals(thirdId));
    assertProblem(accept(recipient.token(), secondId), 409);
    sentInvitations(owner.token(), championship)
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(3))
        .body("items[0].status", org.hamcrest.Matchers.equalTo("PENDING"))
        .body("items[1].status", org.hamcrest.Matchers.equalTo("REPLACED"))
        .body("items[2].status", org.hamcrest.Matchers.equalTo("DECLINED"));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM championship_invitations WHERE championship_id=$1 AND status='PENDING'",
            Tuple.of(championship)));
    assertEquals(3L, auditCount(championship, "INVITATION_CREATED"));
    assertEquals(1L, auditCount(championship, "INVITATION_REPLACED"));
    assertEquals(1L, auditCount(championship, "INVITATION_DECLINED"));
  }

  @Test
  void expiredInvitationCannotBeAcceptedButCanBeReissuedAndIsListedAsExpired() {
    var owner = provision("invite-expired-owner");
    var recipient = provision("invite-expired-recipient");
    var championship = createChampionship(owner.token());
    UUID invitation = UUID.randomUUID();
    Instant createdAt =
        Instant.now().minus(Duration.ofDays(8)).truncatedTo(java.time.temporal.ChronoUnit.MICROS);
    seedExpiredInvitation(invitation, championship, owner.userId(), recipient.userId(), createdAt);

    sentInvitations(owner.token(), championship)
        .then()
        .statusCode(200)
        .body("items[0].status", org.hamcrest.Matchers.equalTo("EXPIRED"));
    receivedInvitations(recipient.token())
        .then()
        .statusCode(200)
        .body("items[0].status", org.hamcrest.Matchers.equalTo("EXPIRED"));
    assertProblem(accept(recipient.token(), invitation), 409);
    Response reissued = invite(owner.token(), championship, recipient.userId());
    reissued.then().statusCode(201).body("status", org.hamcrest.Matchers.equalTo("PENDING"));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM championship_invitations WHERE championship_id=$1 AND status='PENDING'",
            Tuple.of(championship)));
  }

  @Test
  void concurrentAcceptanceCreatesOneMembershipAndOneAuditEvent() throws Exception {
    var owner = provision("invite-concurrent-owner");
    var recipient = provision("invite-concurrent-recipient");
    var championship = createChampionship(owner.token());
    UUID invitation =
        UUID.fromString(
            invite(owner.token(), championship, recipient.userId()).jsonPath().getString("id"));

    var first =
        CompletableFuture.supplyAsync(() -> accept(recipient.token(), invitation).statusCode());
    var second =
        CompletableFuture.supplyAsync(() -> accept(recipient.token(), invitation).statusCode());

    assertEquals(
        List.of(200, 200),
        sorted(List.of(first.get(20, TimeUnit.SECONDS), second.get(20, TimeUnit.SECONDS))));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM championship_members WHERE championship_id=$1 AND user_id=$2",
            Tuple.of(championship, recipient.userId())));
    assertEquals(1L, auditCount(championship, "INVITATION_ACCEPTED"));
  }

  @Test
  void concurrentInviteRequestsLeaveAtMostOnePendingInvitation() throws Exception {
    var owner = provision("invite-concurrent-create-owner");
    var recipient = provision("invite-concurrent-create-recipient");
    var championship = createChampionship(owner.token());

    var first =
        CompletableFuture.supplyAsync(
            () -> invite(owner.token(), championship, recipient.userId()).statusCode());
    var second =
        CompletableFuture.supplyAsync(
            () -> invite(owner.token(), championship, recipient.userId()).statusCode());

    assertEquals(
        List.of(201, 201),
        sorted(List.of(first.get(20, TimeUnit.SECONDS), second.get(20, TimeUnit.SECONDS))));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM championship_invitations WHERE championship_id=$1 AND recipient_user_id=$2 AND status='PENDING'",
            Tuple.of(championship, recipient.userId())));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM championship_invitations WHERE championship_id=$1 AND recipient_user_id=$2 AND status='REPLACED'",
            Tuple.of(championship, recipient.userId())));
    assertEquals(2L, auditCount(championship, "INVITATION_CREATED"));
    assertEquals(1L, auditCount(championship, "INVITATION_REPLACED"));
  }

  @Test
  void concurrentAcceptanceAndCancellationCommitOnlyOneLifecycleTransition() throws Exception {
    var owner = provision("invite-race-owner");
    var recipient = provision("invite-race-recipient");
    var championship = createChampionship(owner.token());
    UUID invitation =
        UUID.fromString(
            invite(owner.token(), championship, recipient.userId()).jsonPath().getString("id"));

    var acceptance =
        CompletableFuture.supplyAsync(() -> accept(recipient.token(), invitation).statusCode());
    var cancellation =
        CompletableFuture.supplyAsync(
            () -> cancel(owner.token(), championship, invitation).statusCode());
    List<Integer> results =
        sorted(
            List.of(acceptance.get(20, TimeUnit.SECONDS), cancellation.get(20, TimeUnit.SECONDS)));

    assertTrue(
        results.equals(List.of(200, 409)) || results.equals(List.of(204, 409)), results.toString());
    long acceptedCount =
        count(
            "SELECT count(*) FROM championship_invitations WHERE id=$1 AND status='ACCEPTED'",
            Tuple.of(invitation));
    long revokedCount =
        count(
            "SELECT count(*) FROM championship_invitations WHERE id=$1 AND status='REVOKED'",
            Tuple.of(invitation));
    assertEquals(1L, acceptedCount + revokedCount);
    assertEquals(
        acceptedCount,
        count(
            "SELECT count(*) FROM championship_members WHERE championship_id=$1 AND user_id=$2 AND role='COLLABORATOR'",
            Tuple.of(championship, recipient.userId())));
    assertEquals(
        1L,
        auditCount(championship, "INVITATION_ACCEPTED")
            + auditCount(championship, "INVITATION_CANCELLED"));
  }

  @Test
  void auditFailureRollsBackInvitationAcceptanceAndMembership() {
    var owner = provision("invite-rollback-owner");
    var recipient = provision("invite-rollback-recipient");
    var championship = createChampionship(owner.token());
    UUID invitation =
        UUID.fromString(
            invite(owner.token(), championship, recipient.userId()).jsonPath().getString("id"));
    execute(
        "CREATE OR REPLACE FUNCTION test_reject_invitation_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action = 'INVITATION_ACCEPTED' THEN RAISE EXCEPTION 'forced invitation audit failure'; END IF; RETURN NEW; END $$");
    execute(
        "CREATE TRIGGER test_reject_invitation_audit BEFORE INSERT ON access_audit_events FOR EACH ROW EXECUTE FUNCTION test_reject_invitation_audit()");
    try {
      assertProblem(accept(recipient.token(), invitation), 500);
      assertEquals(
          1L,
          count(
              "SELECT count(*) FROM championship_invitations WHERE id=$1 AND status='PENDING'",
              Tuple.of(invitation)));
      assertEquals(
          0L,
          count(
              "SELECT count(*) FROM championship_members WHERE championship_id=$1 AND user_id=$2",
              Tuple.of(championship, recipient.userId())));
      assertEquals(0L, auditCount(championship, "INVITATION_ACCEPTED"));
    } finally {
      execute("DROP TRIGGER IF EXISTS test_reject_invitation_audit ON access_audit_events");
      execute("DROP FUNCTION IF EXISTS test_reject_invitation_audit()");
    }
  }

  @Test
  void receivedInvitationsUseBoundedCursorPaginationAndDatabaseRecipientScope() {
    var owner = provision("invite-page-owner");
    var otherOwner = provision("invite-page-other-owner");
    var recipient = provision("invite-page-recipient");
    var unrelated = provision("invite-page-unrelated");
    var championship = createChampionship(owner.token());
    var otherChampionship = createChampionship(otherOwner.token());
    for (int index = 0; index < 22; index++) {
      var targetChampionship = index == 21 ? otherChampionship : championship;
      var targetOwner = index == 21 ? otherOwner : owner;
      invite(targetOwner.token(), targetChampionship, recipient.userId()).then().statusCode(201);
    }

    Response first = receivedInvitations(recipient.token());
    first.then().statusCode(200).body("items.size()", org.hamcrest.Matchers.equalTo(20));
    String cursor = first.jsonPath().getString("nextCursor");
    assertTrue(cursor != null && !cursor.isBlank());
    Response second =
        given()
            .auth()
            .oauth2(recipient.token())
            .accept(ContentType.JSON)
            .get("/api/v1/me/invitations?limit=20&cursor=" + cursor);
    second.then().statusCode(200).body("items.size()", org.hamcrest.Matchers.equalTo(2));
    List<String> firstIds = first.jsonPath().getList("items.id", String.class);
    List<String> secondIds = second.jsonPath().getList("items.id", String.class);
    var allIds = new ArrayList<>(firstIds);
    allIds.addAll(secondIds);
    assertEquals(22, allIds.size());
    assertEquals(22, allIds.stream().distinct().count());
    receivedInvitations(unrelated.token())
        .then()
        .statusCode(200)
        .body("items", org.hamcrest.Matchers.empty());
    Response sentFirstPage = sentInvitations(owner.token(), championship);
    sentFirstPage.then().statusCode(200).body("items.size()", org.hamcrest.Matchers.equalTo(20));
    String sentCursor = sentFirstPage.jsonPath().getString("nextCursor");
    assertTrue(sentCursor != null && !sentCursor.isBlank());
    given()
        .auth()
        .oauth2(owner.token())
        .accept(ContentType.JSON)
        .get("/api/v1/championships/" + championship + "/invitations?cursor=" + sentCursor)
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(1));
    sentInvitations(otherOwner.token(), otherChampionship)
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(1));
    assertProblem(
        given().auth().oauth2(recipient.token()).get("/api/v1/me/invitations?cursor=bad"), 400);
    assertProblem(
        given().auth().oauth2(recipient.token()).get("/api/v1/me/invitations?limit=101"), 400);
  }

  @Test
  void databasePreventsDuplicatePendingInvitationsAndInvalidTerminalTransitions() {
    var owner = provision("invite-constraint-owner");
    var recipient = provision("invite-constraint-recipient");
    var championship = createChampionship(owner.token());
    UUID invitation =
        UUID.fromString(
            invite(owner.token(), championship, recipient.userId()).jsonPath().getString("id"));

    assertSqlState(
        pool.preparedQuery(
                "INSERT INTO championship_invitations "
                    + "(id,championship_id,invited_by_user_id,recipient_user_id,status,created_at,expires_at) "
                    + "VALUES ($1,$2,$3,$4,'PENDING',now(),now()+INTERVAL '168 hours')")
            .execute(Tuple.of(UUID.randomUUID(), championship, owner.userId(), recipient.userId())),
        "23505");

    accept(recipient.token(), invitation).then().statusCode(200);
    assertSqlState(
        pool.preparedQuery(
                "UPDATE championship_invitations SET status='REVOKED', revoked_at=now(), accepted_at=NULL "
                    + "WHERE id=$1")
            .execute(Tuple.of(invitation)),
        "23514");
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM championship_invitations WHERE id=$1 AND status='ACCEPTED'",
            Tuple.of(invitation)));
  }

  private Organizer provision(String subject) {
    String token = token(subject);
    Response response = given().auth().oauth2(token).post("/api/v1/me/provision");
    assertTrue(Set.of(200, 201).contains(response.statusCode()), response.asString());
    return new Organizer(token, UUID.fromString(response.jsonPath().getString("id")));
  }

  private UUID createChampionship(String ownerToken) {
    return UUID.fromString(
        given()
            .auth()
            .oauth2(ownerToken)
            .contentType(ContentType.JSON)
            .body("{\"name\":\"Invitation integration cup\"}")
            .post("/api/v1/championships")
            .then()
            .statusCode(201)
            .extract()
            .jsonPath()
            .getString("id"));
  }

  private Response invite(String token, UUID championshipId, UUID recipientId) {
    return given()
        .auth()
        .oauth2(token)
        .contentType(ContentType.JSON)
        .body("{\"recipientUserId\":\"" + recipientId + "\"}")
        .post("/api/v1/championships/" + championshipId + "/invitations");
  }

  private Response sentInvitations(String token, UUID championshipId) {
    return given()
        .auth()
        .oauth2(token)
        .accept(ContentType.JSON)
        .get("/api/v1/championships/" + championshipId + "/invitations");
  }

  private Response receivedInvitations(String token) {
    return given().auth().oauth2(token).accept(ContentType.JSON).get("/api/v1/me/invitations");
  }

  private Response accept(String token, UUID invitationId) {
    return given().auth().oauth2(token).post("/api/v1/me/invitations/" + invitationId + "/accept");
  }

  private Response decline(String token, UUID invitationId) {
    return given().auth().oauth2(token).post("/api/v1/me/invitations/" + invitationId + "/decline");
  }

  private Response cancel(String token, UUID championshipId, UUID invitationId) {
    return given()
        .auth()
        .oauth2(token)
        .delete("/api/v1/championships/" + championshipId + "/invitations/" + invitationId);
  }

  private Response getChampionship(String token, UUID championshipId) {
    return given().auth().oauth2(token).get("/api/v1/championships/" + championshipId);
  }

  private Response patchChampionship(String token, UUID championshipId) {
    return given()
        .auth()
        .oauth2(token)
        .header("If-Match", "\"0\"")
        .contentType("application/merge-patch+json")
        .body("{\"name\":\"Must be forbidden\"}")
        .patch("/api/v1/championships/" + championshipId);
  }

  private void addMember(UUID championshipId, UUID userId, String role) {
    pool.preparedQuery(
            "INSERT INTO championship_members (championship_id,user_id,role,created_at) VALUES ($1,$2,$3,now())")
        .execute(Tuple.of(championshipId, userId, role))
        .await()
        .atMost(TIMEOUT);
  }

  private void seedExpiredInvitation(
      UUID invitationId, UUID championshipId, UUID ownerId, UUID recipientId, Instant createdAt) {
    var created = createdAt.atOffset(ZoneOffset.UTC);
    var expires = createdAt.plus(Duration.ofDays(7)).atOffset(ZoneOffset.UTC);
    pool.preparedQuery(
            "INSERT INTO championship_invitations (id,championship_id,invited_by_user_id,recipient_user_id,status,created_at,expires_at) "
                + "VALUES ($1,$2,$3,$4,'PENDING',$5,$6)")
        .execute(Tuple.of(invitationId, championshipId, ownerId, recipientId, created, expires))
        .await()
        .atMost(TIMEOUT);
  }

  private long auditCount(UUID championshipId, String action) {
    return count(
        "SELECT count(*) FROM access_audit_events WHERE championship_id=$1 AND action=$2",
        Tuple.of(championshipId, action));
  }

  private long count(String sql, Tuple parameters) {
    var rows = pool.preparedQuery(sql).execute(parameters).await().atMost(TIMEOUT);
    return rows.iterator().next().getLong(0);
  }

  private void execute(String sql) {
    pool.query(sql).execute().await().atMost(TIMEOUT);
  }

  private void assertSqlState(io.smallrye.mutiny.Uni<?> operation, String expectedSqlState) {
    Throwable failure =
        org.junit.jupiter.api.Assertions.assertThrows(
            RuntimeException.class, () -> operation.await().atMost(TIMEOUT));
    Throwable cause = failure;
    while (cause != null && !(cause instanceof PgException)) {
      cause = cause.getCause();
    }
    assertTrue(cause instanceof PgException, failure.getClass().getName());
    assertEquals(expectedSqlState, ((PgException) cause).getCode());
  }

  private void assertProblem(Response response, int status) {
    response.then().statusCode(status).contentType("application/problem+json");
  }

  private String token(String subject) {
    return Jwt.claims()
        .subject(subject)
        .issuer(ISSUER)
        .audience(Set.of(AUDIENCE))
        .expiresAt(Instant.now().plusSeconds(300))
        .sign();
  }

  private static List<Integer> sorted(List<Integer> values) {
    return values.stream().sorted().toList();
  }

  private record Organizer(String token, UUID userId) {}
}
