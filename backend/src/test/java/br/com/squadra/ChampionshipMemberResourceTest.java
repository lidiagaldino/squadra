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
import jakarta.inject.Inject;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;

@QuarkusTest
@TestProfile(InvitationTestProfile.class)
@QuarkusTestResource(OidcWiremockTestResource.class)
class ChampionshipMemberResourceTest {

  private static final String ISSUER = "https://server.example.com";
  private static final String AUDIENCE = "https://service.example.com";

  @Inject PgPool pool;

  @Test
  void ownerCanListReadSelfAndChangePermissionsWithAuditedVersionedAuthorization() {
    var owner = provision("member-admin-owner");
    var collaborator = provision("member-admin-collaborator");
    var unrelated = provision("member-admin-unrelated");
    UUID championship = createChampionship(owner.token());
    addMember(championship, collaborator.userId(), "COLLABORATOR");

    Response list = list(owner.token(), championship, null);
    list.then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(2))
        .body(
            "items.find { it.userId == '" + owner.userId() + "' }.role",
            org.hamcrest.Matchers.equalTo("OWNER"))
        .body(
            "items.find { it.userId == '" + collaborator.userId() + "' }.effectivePermissions",
            org.hamcrest.Matchers.equalTo(List.of("READ_CHAMPIONSHIP")));
    assertFalse(list.asString().contains("member-admin-collaborator"));
    getMe(collaborator.token(), championship)
        .then()
        .statusCode(200)
        .body("role", org.hamcrest.Matchers.equalTo("COLLABORATOR"));
    assertProblem(list(collaborator.token(), championship, null), 403);
    assertProblem(getMember(unrelated.token(), championship, collaborator.userId()), 404);
    assertProblem(getMember(owner.token(), championship, UUID.randomUUID()), 404);
    assertProblem(
        updatePermissions(
            unrelated.token(), championship, collaborator.userId(), null, "[]", "reason"),
        404);
    given().get("/api/v1/championships/" + championship + "/members").then().statusCode(401);

    assertProblem(
        updatePermissions(owner.token(), championship, collaborator.userId(), null, "[]", "reason"),
        428);
    assertProblem(
        updatePermissions(
            owner.token(), championship, collaborator.userId(), "W/\"0\"", "[]", "reason"),
        400);
    assertProblem(
        updatePermissions(
            owner.token(), championship, collaborator.userId(), "\"7\"", "[]", "reason"),
        412);
    assertProblem(
        updatePermissions(
            collaborator.token(), championship, collaborator.userId(), null, "[]", "reason"),
        403);
    assertProblem(
        updatePermissions(owner.token(), championship, owner.userId(), "\"0\"", "[]", "reason"),
        409);

    Response granted =
        updatePermissions(
            owner.token(),
            championship,
            collaborator.userId(),
            "\"0\"",
            "[\"EDIT_CHAMPIONSHIP\"]",
            "Responsável pela edição do evento");
    granted
        .then()
        .statusCode(200)
        .header("ETag", "\"1\"")
        .body("version", org.hamcrest.Matchers.equalTo(1))
        .body(
            "effectivePermissions",
            org.hamcrest.Matchers.hasItems("READ_CHAMPIONSHIP", "EDIT_CHAMPIONSHIP"));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM championship_member_permissions WHERE championship_id=$1 AND user_id=$2",
            Tuple.of(championship, collaborator.userId())));
    assertEquals(1L, auditCount(championship, "PERMISSION_GRANTED"));
    assertEquals(
        "Responsável pela edição do evento",
        scalarString(
            "SELECT justification FROM access_audit_events WHERE championship_id=$1 AND action='PERMISSION_GRANTED'",
            Tuple.of(championship)));

    Response noOpGrant =
        updatePermissions(
                owner.token(),
                championship,
                collaborator.userId(),
                granted.getHeader("ETag"),
                "[\"EDIT_CHAMPIONSHIP\"]",
                "")
            .then()
            .statusCode(200)
            .header("ETag", "\"1\"")
            .body("version", org.hamcrest.Matchers.equalTo(1))
            .extract()
            .response();
    assertEquals(1L, auditCount(championship, "PERMISSION_GRANTED"));

    var championshipEtag =
        getChampionship(collaborator.token(), championship)
            .then()
            .statusCode(200)
            .extract()
            .header("ETag");
    patchChampionship(collaborator.token(), championship, championshipEtag)
        .then()
        .statusCode(200)
        .body("name", org.hamcrest.Matchers.equalTo("Updated by collaborator"));

    Response revoked =
        updatePermissions(
            owner.token(),
            championship,
            collaborator.userId(),
            noOpGrant.getHeader("ETag"),
            "[]",
            "Edição encerrada");
    revoked
        .then()
        .statusCode(200)
        .header("ETag", "\"2\"")
        .body("version", org.hamcrest.Matchers.equalTo(2))
        .body("permissions", org.hamcrest.Matchers.empty());
    assertEquals(
        0L,
        count(
            "SELECT count(*) FROM championship_member_permissions WHERE championship_id=$1 AND user_id=$2",
            Tuple.of(championship, collaborator.userId())));
    assertEquals(1L, auditCount(championship, "PERMISSION_REVOKED"));
    patchChampionship(collaborator.token(), championship, "\"1\"").then().statusCode(403);
    assertProblem(getMember(unrelated.token(), championship, collaborator.userId()), 404);
  }

  @Test
  void removalRequiresVersionAndJustificationAndAuditFailureRollsBackMembershipDeletion() {
    var owner = provision("member-remove-owner");
    var collaborator = provision("member-remove-collaborator");
    UUID championship = createChampionship(owner.token());
    addMember(championship, collaborator.userId(), "COLLABORATOR");
    updatePermissions(
            owner.token(),
            championship,
            collaborator.userId(),
            "\"0\"",
            "[\"EDIT_CHAMPIONSHIP\"]",
            "Granted")
        .then()
        .statusCode(200);

    assertProblem(remove(owner.token(), championship, collaborator.userId(), null, "reason"), 428);
    assertProblem(remove(owner.token(), championship, collaborator.userId(), "bad", "reason"), 400);
    assertProblem(
        remove(owner.token(), championship, collaborator.userId(), "\"0\"", "reason"), 412);
    assertProblem(remove(owner.token(), championship, owner.userId(), "\"0\"", "reason"), 409);
    assertProblem(remove(owner.token(), championship, collaborator.userId(), "\"1\"", "  "), 422);

    execute(
        "CREATE OR REPLACE FUNCTION test_reject_member_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action = 'MEMBER_REMOVED' THEN RAISE EXCEPTION 'forced member audit failure'; END IF; RETURN NEW; END $$");
    execute(
        "CREATE TRIGGER test_reject_member_audit BEFORE INSERT ON access_audit_events FOR EACH ROW EXECUTE FUNCTION test_reject_member_audit()");
    try {
      assertProblem(
          remove(
              owner.token(), championship, collaborator.userId(), "\"1\"", "Auditoria obrigatória"),
          500);
      assertEquals(1L, membershipCount(championship, collaborator.userId()));
      assertEquals(0L, auditCount(championship, "MEMBER_REMOVED"));
    } finally {
      execute("DROP TRIGGER IF EXISTS test_reject_member_audit ON access_audit_events");
      execute("DROP FUNCTION IF EXISTS test_reject_member_audit()");
    }

    remove(owner.token(), championship, collaborator.userId(), "\"1\"", "Acesso encerrado")
        .then()
        .statusCode(204);
    assertEquals(0L, membershipCount(championship, collaborator.userId()));
    assertEquals(
        0L,
        count(
            "SELECT count(*) FROM championship_member_permissions WHERE championship_id=$1 AND user_id=$2",
            Tuple.of(championship, collaborator.userId())));
    assertEquals(1L, auditCount(championship, "MEMBER_REMOVED"));
    assertProblem(getChampionship(collaborator.token(), championship), 404);
    assertProblem(
        remove(owner.token(), championship, collaborator.userId(), "\"2\"", "Repeat"), 404);
  }

  @Test
  void memberCursorIsBoundedStableAndChampionshipScoped() {
    var owner = provision("member-page-owner");
    var otherOwner = provision("member-page-other-owner");
    UUID championship = createChampionship(owner.token());
    UUID otherChampionship = createChampionship(otherOwner.token());
    for (int index = 0; index < 22; index++) {
      var user = provision("member-page-row-" + index);
      addMember(index == 21 ? otherChampionship : championship, user.userId(), "COLLABORATOR");
    }

    Response first = list(owner.token(), championship, "?limit=20");
    first.then().statusCode(200).body("items.size()", org.hamcrest.Matchers.equalTo(20));
    String cursor = first.jsonPath().getString("nextCursor");
    assertTrue(cursor != null && !cursor.isBlank());
    Response second = list(owner.token(), championship, "?limit=20&cursor=" + cursor);
    second.then().statusCode(200).body("items.size()", org.hamcrest.Matchers.equalTo(2));
    List<String> firstIds = first.jsonPath().getList("items.userId", String.class);
    List<String> secondIds = second.jsonPath().getList("items.userId", String.class);
    ArrayList<String> all = new ArrayList<>(firstIds);
    all.addAll(secondIds);
    assertEquals(22, all.size());
    assertEquals(22, all.stream().distinct().count());
    assertProblem(list(owner.token(), championship, "?cursor=broken"), 400);
    assertProblem(list(owner.token(), championship, "?limit=101"), 400);
    assertProblem(list(owner.token(), otherChampionship, null), 404);
  }

  @Test
  void concurrentPermissionUpdatesWithSameMembershipVersionAllowOnlyOneMutation() {
    var owner = provision("member-race-owner");
    var collaborator = provision("member-race-collaborator");
    UUID championship = createChampionship(owner.token());
    addMember(championship, collaborator.userId(), "COLLABORATOR");
    updatePermissions(
            owner.token(),
            championship,
            collaborator.userId(),
            "\"0\"",
            "[\"EDIT_CHAMPIONSHIP\"]",
            "Grant access")
        .then()
        .statusCode(200);
    var revoke =
        CompletableFuture.supplyAsync(() ->
            updatePermissions(
                owner.token(),
                championship,
                collaborator.userId(),
                "\"1\"",
                "[]",
                "Revoke access"));
    var removal =
        CompletableFuture.supplyAsync(() ->
            remove(
                owner.token(),
                championship,
                collaborator.userId(),
                "\"1\"",
                "Remove collaborator"));

    Response revokeResponse = revoke.join();
    Response removalResponse = removal.join();
    assertTrue(
        (revokeResponse.statusCode() == 200 && removalResponse.statusCode() == 412)
            || (revokeResponse.statusCode() == 404 && removalResponse.statusCode() == 204));
    assertEquals(1L, auditCount(championship, "PERMISSION_GRANTED"));
    assertEquals(
        1L,
        auditCount(championship, "MEMBER_REMOVED")
            + auditCount(championship, "PERMISSION_REVOKED"));
    if (membershipCount(championship, collaborator.userId()) == 1) {
      assertEquals(
          0L,
          count(
              "SELECT count(*) FROM championship_member_permissions WHERE championship_id=$1 AND user_id=$2",
              Tuple.of(championship, collaborator.userId())));
      assertEquals(
          2L,
          count(
              "SELECT version FROM championship_members WHERE championship_id=$1 AND user_id=$2",
              Tuple.of(championship, collaborator.userId())));
    }
  }

  @Test
  void championshipEditRacingWithPermissionRevocationIsRecheckedOnSubsequentRequests() {
    var owner = provision("member-edit-revoke-owner");
    var collaborator = provision("member-edit-revoke-collaborator");
    UUID championship = createChampionship(owner.token());
    addMember(championship, collaborator.userId(), "COLLABORATOR");
    updatePermissions(
            owner.token(),
            championship,
            collaborator.userId(),
            "\"0\"",
            "[\"EDIT_CHAMPIONSHIP\"]",
            "Grant temporary editing")
        .then()
        .statusCode(200);
    String championshipEtag =
        getChampionship(collaborator.token(), championship)
            .then()
            .statusCode(200)
            .extract()
            .header("ETag");

    var edit =
        CompletableFuture.supplyAsync(
            () -> patchChampionship(collaborator.token(), championship, championshipEtag));
    var revoke =
        CompletableFuture.supplyAsync(() ->
            updatePermissions(
                owner.token(),
                championship,
                collaborator.userId(),
                "\"1\"",
                "[]",
                "Revoke temporary editing"));

    Response editResponse = edit.join();
    Response revokeResponse = revoke.join();
    assertTrue(editResponse.statusCode() == 200 || editResponse.statusCode() == 403);
    revokeResponse.then().statusCode(200).header("ETag", "\"2\"");
    patchChampionship(collaborator.token(), championship, "\"0\"").then().statusCode(403);
  }

  @Test
  void championshipEditRacingWithMembershipRemovalCannotRestoreAccess() {
    var owner = provision("member-edit-remove-owner");
    var collaborator = provision("member-edit-remove-collaborator");
    UUID championship = createChampionship(owner.token());
    addMember(championship, collaborator.userId(), "COLLABORATOR");
    updatePermissions(
            owner.token(),
            championship,
            collaborator.userId(),
            "\"0\"",
            "[\"EDIT_CHAMPIONSHIP\"]",
            "Grant temporary editing")
        .then()
        .statusCode(200);
    String championshipEtag =
        getChampionship(collaborator.token(), championship)
            .then()
            .statusCode(200)
            .extract()
            .header("ETag");

    var edit =
        CompletableFuture.supplyAsync(
            () -> patchChampionship(collaborator.token(), championship, championshipEtag));
    var removal =
        CompletableFuture.supplyAsync(() ->
            remove(
                owner.token(),
                championship,
                collaborator.userId(),
                "\"1\"",
                "Remove after editing access"));

    Response editResponse = edit.join();
    removal.join().then().statusCode(204);
    assertTrue(editResponse.statusCode() == 200 || editResponse.statusCode() == 404);
    assertProblem(getChampionship(collaborator.token(), championship), 404);
    assertProblem(patchChampionship(collaborator.token(), championship, "\"0\""), 404);
  }

  @Test
  void replayingAnAcceptedInvitationAfterRemovalDoesNotRestoreMembership() {
    var owner = provision("member-replay-owner");
    var collaborator = provision("member-replay-collaborator");
    UUID championship = createChampionship(owner.token());
    UUID invitation = createInvitation(owner.token(), championship, collaborator.userId());

    acceptInvitation(collaborator.token(), invitation).then().statusCode(200);
    remove(owner.token(), championship, collaborator.userId(), "\"0\"", "Acesso encerrado")
        .then()
        .statusCode(204);
    acceptInvitation(collaborator.token(), invitation).then().statusCode(200);

    assertEquals(0L, membershipCount(championship, collaborator.userId()));
    assertEquals(1L, auditCount(championship, "INVITATION_ACCEPTED"));
    assertEquals(1L, auditCount(championship, "MEMBER_REMOVED"));
    assertProblem(getChampionship(collaborator.token(), championship), 404);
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
            .body("{\"name\":\"Membership administration cup\"}")
            .post("/api/v1/championships")
            .then()
            .statusCode(201)
            .extract()
            .jsonPath()
            .getString("id"));
  }

  private void addMember(UUID championshipId, UUID userId, String role) {
    pool.preparedQuery(
            "INSERT INTO championship_members (championship_id,user_id,role,created_at) VALUES ($1,$2,$3,now())")
        .execute(Tuple.of(championshipId, userId, role))
        .await()
        .indefinitely();
  }

  private Response list(String token, UUID championship, String query) {
    return given()
        .auth()
        .oauth2(token)
        .accept(ContentType.JSON)
        .get("/api/v1/championships/" + championship + "/members" + (query == null ? "" : query));
  }

  private Response getMember(String token, UUID championship, UUID userId) {
    return given()
        .auth()
        .oauth2(token)
        .get("/api/v1/championships/" + championship + "/members/" + userId);
  }

  private Response getMe(String token, UUID championship) {
    return given()
        .auth()
        .oauth2(token)
        .get("/api/v1/championships/" + championship + "/members/me");
  }

  private Response updatePermissions(
      String token,
      UUID championship,
      UUID userId,
      String etag,
      String permissions,
      String justification) {
    var request =
        given()
            .auth()
            .oauth2(token)
            .contentType(ContentType.JSON)
            .body(
                "{\"permissions\":"
                    + permissions
                    + ",\"justification\":\""
                    + justification
                    + "\"}");
    if (etag != null) request.header("If-Match", etag);
    return request.put(
        "/api/v1/championships/" + championship + "/members/" + userId + "/permissions");
  }

  private Response remove(
      String token, UUID championship, UUID userId, String etag, String justification) {
    var request =
        given()
            .auth()
            .oauth2(token)
            .contentType(ContentType.JSON)
            .body("{\"justification\":\"" + justification + "\"}");
    if (etag != null) request.header("If-Match", etag);
    return request.post(
        "/api/v1/championships/" + championship + "/members/" + userId + "/removal");
  }

  private Response getChampionship(String token, UUID championship) {
    return given().auth().oauth2(token).get("/api/v1/championships/" + championship);
  }

  private UUID createInvitation(String token, UUID championship, UUID recipient) {
    return UUID.fromString(
        given()
            .auth()
            .oauth2(token)
            .contentType(ContentType.JSON)
            .body("{\"recipientUserId\":\"" + recipient + "\"}")
            .post("/api/v1/championships/" + championship + "/invitations")
            .then()
            .statusCode(201)
            .extract()
            .jsonPath()
            .getString("id"));
  }

  private Response acceptInvitation(String token, UUID invitation) {
    return given().auth().oauth2(token).post("/api/v1/me/invitations/" + invitation + "/accept");
  }

  private Response patchChampionship(String token, UUID championship, String etag) {
    return given()
        .auth()
        .oauth2(token)
        .header("If-Match", etag)
        .contentType("application/merge-patch+json")
        .body("{\"name\":\"Updated by collaborator\"}")
        .patch("/api/v1/championships/" + championship);
  }

  private String token(String subject) {
    return Jwt.claims()
        .subject(subject)
        .issuer(ISSUER)
        .audience(Set.of(AUDIENCE))
        .expiresAt(Instant.now().plusSeconds(300))
        .sign();
  }

  private long membershipCount(UUID championship, UUID user) {
    return count(
        "SELECT count(*) FROM championship_members WHERE championship_id=$1 AND user_id=$2",
        Tuple.of(championship, user));
  }

  private long auditCount(UUID championship, String action) {
    return count(
        "SELECT count(*) FROM access_audit_events WHERE championship_id=$1 AND action=$2",
        Tuple.of(championship, action));
  }

  private long count(String sql, Tuple tuple) {
    return pool.preparedQuery(sql)
        .execute(tuple)
        .await()
        .indefinitely()
        .iterator()
        .next()
        .getLong(0);
  }

  private String scalarString(String sql, Tuple tuple) {
    return pool.preparedQuery(sql)
        .execute(tuple)
        .await()
        .indefinitely()
        .iterator()
        .next()
        .getString(0);
  }

  private void execute(String sql) {
    pool.query(sql).execute().await().indefinitely();
  }

  private void assertProblem(Response response, int status) {
    response.then().statusCode(status).contentType("application/problem+json");
  }

  private record Organizer(String token, UUID userId) {}
}
