package br.com.squadra;

import static io.restassured.RestAssured.given;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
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
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;

@QuarkusTest
@TestProfile(CategoryTestProfile.class)
@QuarkusTestResource(OidcWiremockTestResource.class)
class ChampionshipTeamResourceTest {

  private static final String ISSUER = "https://server.example.com";
  private static final String AUDIENCE = "https://service.example.com";

  @Inject PgPool pool;

  @Test
  void teamCrudUsesPersistedIndependentPermissionsAndCommittedVersions() {
    var owner = provision("team-crud-owner");
    var otherOwner = provision("team-crud-other-owner");
    var manager = provision("team-crud-manager");
    var categoryManager = provision("team-crud-category-manager");
    var championshipEditor = provision("team-crud-championship-editor");
    var reader = provision("team-crud-reader");
    var outsider = provision("team-crud-outsider");
    UUID championship = createChampionship(owner.token());
    UUID otherChampionship = createChampionship(otherOwner.token());
    addMember(championship, manager.userId());
    addMember(championship, categoryManager.userId());
    addMember(championship, championshipEditor.userId());
    addMember(championship, reader.userId());
    grant(owner.token(), championship, manager.userId(), "MANAGE_TEAMS");
    grant(owner.token(), championship, categoryManager.userId(), "MANAGE_CATEGORIES");
    grant(owner.token(), championship, championshipEditor.userId(), "EDIT_CHAMPIONSHIP");

    UUID category = createCategory(owner.token(), championship, "Adulto");
    UUID secondCategory = createCategory(owner.token(), championship, "Juvenil");
    UUID foreignCategory = createCategory(otherOwner.token(), otherChampionship, "Adulto");
    UUID team = createTeam(owner.token(), championship, category, "  Águias   FC ", "Cadastro");

    assertProblem(given().get(teamsPath(championship)), 401);
    assertProblem(
        given()
            .contentType(ContentType.JSON)
            .body(Map.of("name", "Unauthenticated", "justification", "Create"))
            .post(categoryTeamsPath(championship, category)),
        401);
    getTeam(reader.token(), championship, category, team)
        .then()
        .statusCode(200)
        .body("name", org.hamcrest.Matchers.equalTo("Águias FC"))
        .body("version", org.hamcrest.Matchers.equalTo(0));
    assertProblem(
        createTeamRequest(reader.token(), championship, category, "Read only", "Cadastro"), 403);
    assertProblem(
        createTeamRequest(
            categoryManager.token(), championship, category, "Wrong grant", "Cadastro"),
        403);
    assertProblem(
        createTeamRequest(
            championshipEditor.token(), championship, category, "Wrong grant", "Cadastro"),
        403);
    assertProblem(getTeam(outsider.token(), championship, category, team), 404);
    assertProblem(getTeam(owner.token(), otherChampionship, category, team), 404);
    assertProblem(list(owner.token(), championship, "?categoryId=" + foreignCategory), 404);

    assertProblem(
        update(outsider.token(), championship, category, team, "bad", Map.of("name", "Changed")),
        404);
    assertProblem(
        update(reader.token(), championship, category, team, "bad", Map.of("name", "Changed")),
        403);
    assertProblem(
        update(owner.token(), championship, category, team, null, Map.of("name", "Changed")), 428);
    assertProblem(
        update(owner.token(), championship, category, team, "W/\"0\"", Map.of("name", "Changed")),
        400);
    assertProblem(
        update(owner.token(), championship, category, team, "\"9\"", Map.of("name", "Changed")),
        412);

    Response first =
        update(
            owner.token(),
            championship,
            category,
            team,
            "\"0\"",
            Map.of("name", "Águias Femininas", "justification", "Ajuste solicitado"));
    first
        .then()
        .statusCode(200)
        .header("ETag", "\"1\"")
        .body("version", org.hamcrest.Matchers.equalTo(1));
    Response second =
        update(
            manager.token(),
            championship,
            category,
            team,
            first.getHeader("ETag"),
            Map.of("name", "Águias FC Feminino", "justification", "Nome atualizado"));
    second
        .then()
        .statusCode(200)
        .header("ETag", "\"2\"")
        .body("version", org.hamcrest.Matchers.equalTo(2));
    Response noOp =
        update(
            manager.token(),
            championship,
            category,
            team,
            second.getHeader("ETag"),
            Map.of("name", " Águias   FC Feminino "));
    noOp.then()
        .statusCode(200)
        .header("ETag", "\"2\"")
        .body("version", org.hamcrest.Matchers.equalTo(2));
    assertEquals(2L, businessAuditCount(championship, "TEAM_UPDATED"));
    assertProblem(
        update(
            manager.token(),
            championship,
            category,
            team,
            "\"1\"",
            Map.of("name", "Stale", "justification", "Update")),
        412);
    assertProblem(
        update(
            manager.token(),
            championship,
            category,
            team,
            "\"2\"",
            Map.of("name", "Changed", "justification", " ")),
        422);
    assertProblem(
        update(
            manager.token(),
            championship,
            category,
            team,
            "\"2\"",
            Map.of("name", "x", "justification", "short")),
        422);
    assertProblem(
        update(
            manager.token(),
            championship,
            category,
            team,
            "\"2\"",
            Map.of("name", "x".repeat(101), "justification", "long")),
        422);

    UUID sameNameDifferentCategory =
        createTeam(
            manager.token(),
            championship,
            secondCategory,
            "Águias FC Feminino",
            "Cadastro independente");
    assertTrue(!team.equals(sameNameDifferentCategory));
    assertProblem(
        createTeamRequest(
            manager.token(), championship, category, " áGUIAS   fc FEMININO ", "Duplicata"),
        409);
    assertProblem(createTeamRequest(manager.token(), championship, category, "A", "Short"), 422);
    assertProblem(createTeamRequest(manager.token(), championship, category, "Nova", " "), 422);
    assertProblem(
        createTeamRequest(
            manager.token(), championship, foreignCategory, "Cross scope", "Cadastro"),
        404);

    getCategory(owner.token(), championship, category)
        .then()
        .statusCode(200)
        .body("teamCount", org.hamcrest.Matchers.equalTo(1));
    list(owner.token(), championship, "?categoryId=" + category)
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(1));
    list(reader.token(), championship, "").then().statusCode(200);

    updatePermissions(
            owner.token(),
            championship,
            manager.userId(),
            "\"1\"",
            List.of(),
            "Revogar gestão de equipes")
        .then()
        .statusCode(200);
    assertProblem(
        createTeamRequest(manager.token(), championship, category, "After revocation", "Cadastro"),
        403);

    assertProblem(remove(owner.token(), championship, category, team, null, "Remover equipe"), 428);
    assertProblem(
        remove(owner.token(), championship, category, team, "W/\"2\"", "Remover equipe"), 400);
    assertProblem(
        remove(owner.token(), championship, category, team, "\"1\"", "Remover equipe"), 412);
    assertProblem(remove(owner.token(), championship, category, team, "\"2\"", " "), 422);
    remove(owner.token(), championship, category, team, "\"2\"", "Remover equipe")
        .then()
        .statusCode(204);
    assertProblem(getTeam(owner.token(), championship, category, team), 404);
    getCategory(owner.token(), championship, category)
        .then()
        .statusCode(200)
        .body("teamCount", org.hamcrest.Matchers.equalTo(0));
    assertEquals(1L, businessAuditCount(championship, "TEAM_DELETED"));
    assertEquals(
        4L,
        count("SELECT count(*) FROM business_audit_events WHERE resource_id=$1", Tuple.of(team)));
  }

  @Test
  void teamListingSupportsLiteralSearchFilteringAndBoundedStablePagination() {
    var owner = provision("team-list-owner");
    UUID championship = createChampionship(owner.token());
    UUID category = createCategory(owner.token(), championship, "Open");
    UUID otherCategory = createCategory(owner.token(), championship, "Sub 18");
    UUID literal = createTeam(owner.token(), championship, category, "A_10% FC", "Cadastro");
    createTeam(
        owner.token(), championship, otherCategory, "A_10% FC", "Mesmo nome em outra categoria");
    for (int i = 0; i < 22; i++) {
      createTeam(
          owner.token(), championship, category, String.format("Equipe %02d", i), "Cadastro");
    }

    Response first = list(owner.token(), championship, "?categoryId=" + category + "&limit=20");
    first.then().statusCode(200).body("items.size()", org.hamcrest.Matchers.equalTo(20));
    String cursor = first.jsonPath().getString("nextCursor");
    Response second =
        list(owner.token(), championship, "?categoryId=" + category + "&limit=20&cursor=" + cursor);
    second.then().statusCode(200).body("items.size()", org.hamcrest.Matchers.equalTo(3));
    List<String> ids = new ArrayList<>(first.jsonPath().getList("items.id", String.class));
    ids.addAll(second.jsonPath().getList("items.id", String.class));
    assertEquals(23, ids.size());
    assertEquals(23, ids.stream().distinct().count());

    given()
        .auth()
        .oauth2(owner.token())
        .queryParam("q", "%")
        .get(teamsPath(championship))
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(2));
    given()
        .auth()
        .oauth2(owner.token())
        .queryParam("q", "_10%")
        .get(teamsPath(championship))
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(2));
    assertProblem(list(owner.token(), championship, "?limit=101"), 400);
    assertProblem(list(owner.token(), championship, "?cursor=invalid"), 400);
    assertProblem(
        list(owner.token(), championship, "?categoryId=" + otherCategory + "&cursor=" + cursor),
        400);
    assertProblem(
        given().auth().oauth2(owner.token()).queryParam("q", " ").get(teamsPath(championship)),
        400);
  }

  @Test
  void teamAuditFailureRollsBackCreationUpdateAndRemovalAndDeletionNeverCascades() {
    var owner = provision("team-audit-owner");
    UUID championship = createChampionship(owner.token());
    UUID category = createCategory(owner.token(), championship, "Audit");

    installAuditRejector("TEAM_CREATED");
    try {
      assertProblem(
          createTeamRequest(owner.token(), championship, category, "Rollback team", "Create"), 500);
      assertEquals(0L, teamCount(category));
      assertEquals(0L, businessAuditCount(championship, "TEAM_CREATED"));
    } finally {
      removeAuditRejector();
    }

    UUID team = createTeam(owner.token(), championship, category, "Persistent team", "Create");
    installAuditRejector("TEAM_UPDATED");
    try {
      assertProblem(
          update(
              owner.token(),
              championship,
              category,
              team,
              "\"0\"",
              Map.of("name", "Changed", "justification", "Update")),
          500);
      assertEquals(
          "Persistent team", scalarString("SELECT name FROM teams WHERE id=$1", Tuple.of(team)));
      assertEquals(0L, businessAuditCount(championship, "TEAM_UPDATED"));
    } finally {
      removeAuditRejector();
    }

    execute(
        "CREATE TABLE test_team_dependency (id UUID PRIMARY KEY, team_id UUID NOT NULL REFERENCES teams(id) ON DELETE RESTRICT)");
    execute(
        "INSERT INTO test_team_dependency (id,team_id) VALUES ('"
            + UUID.randomUUID()
            + "','"
            + team
            + "')");
    assertProblem(remove(owner.token(), championship, category, team, "\"0\"", "Delete"), 409);
    assertEquals(0L, businessAuditCount(championship, "TEAM_DELETED"));
    execute("DROP TABLE test_team_dependency");

    installAuditRejector("TEAM_DELETED");
    try {
      assertProblem(remove(owner.token(), championship, category, team, "\"0\"", "Delete"), 500);
      assertEquals(1L, teamCount(category));
      assertEquals(0L, businessAuditCount(championship, "TEAM_DELETED"));
    } finally {
      removeAuditRejector();
    }
    remove(owner.token(), championship, category, team, "\"0\"", "Effective delete")
        .then()
        .statusCode(204);
    assertEquals(1L, businessAuditCount(championship, "TEAM_DELETED"));
    assertEquals(
        2L,
        count("SELECT count(*) FROM business_audit_events WHERE resource_id=$1", Tuple.of(team)));
    assertDatabaseFailure(
        pool.preparedQuery("DELETE FROM business_audit_events WHERE resource_id=$1")
            .execute(Tuple.of(team)));
  }

  @Test
  void concurrentCategoryRemovalAndTeamCreationPreserveReferentialIntegrity() {
    var owner = provision("team-category-delete-race-owner");
    UUID championship = createChampionship(owner.token());
    UUID category = createCategory(owner.token(), championship, "Race");
    var createFuture =
        CompletableFuture.supplyAsync(() ->
            createTeamRequest(owner.token(), championship, category, "Racing team", "Create"));
    var removeFuture =
        CompletableFuture.supplyAsync(() -> removeCategory(owner.token(), championship, category));
    Response created = createFuture.join();
    Response removed = removeFuture.join();
    assertTrue(
        (created.statusCode() == 201 && removed.statusCode() == 409)
            || (created.statusCode() == 404 && removed.statusCode() == 204));
    if (created.statusCode() == 201) {
      assertEquals(1L, teamCount(category));
      assertEquals(1L, categoryCount(championship));
    } else {
      assertEquals(0L, categoryCount(championship));
      assertEquals(0L, teamCount(category));
    }
  }

  @Test
  void concurrentDuplicateTeamCreationLeavesOneTeamAndOneAuditEvent() {
    var owner = provision("team-duplicate-race-owner");
    UUID championship = createChampionship(owner.token());
    UUID category = createCategory(owner.token(), championship, "Duplicate race");

    var firstCreate =
        CompletableFuture.supplyAsync(() ->
            createTeamRequest(owner.token(), championship, category, "Racing FC", "Create A"));
    var secondCreate =
        CompletableFuture.supplyAsync(() ->
            createTeamRequest(owner.token(), championship, category, " racing   fc ", "Create B"));

    Response first = firstCreate.join();
    Response second = secondCreate.join();
    assertTrue(Set.of(first.statusCode(), second.statusCode()).equals(Set.of(201, 409)));
    assertEquals(1L, teamCount(category));
    assertEquals(1L, businessAuditCount(championship, "TEAM_CREATED"));
  }

  @Test
  void concurrentTeamUpdateAndRemovalCannotLoseVersionOrAuditChanges() {
    var owner = provision("team-update-remove-race-owner");
    UUID championship = createChampionship(owner.token());
    UUID category = createCategory(owner.token(), championship, "Update remove race");
    UUID team = createTeam(owner.token(), championship, category, "Original team", "Create");

    var updateFuture =
        CompletableFuture.supplyAsync(() ->
            update(
                owner.token(),
                championship,
                category,
                team,
                "\"0\"",
                Map.of("name", "Updated team", "justification", "Rename")));
    var removeFuture =
        CompletableFuture.supplyAsync(
            () -> remove(owner.token(), championship, category, team, "\"0\"", "Remove"));

    Response updated = updateFuture.join();
    Response removed = removeFuture.join();
    assertTrue(
        (updated.statusCode() == 200 && removed.statusCode() == 412)
            || (updated.statusCode() == 404 && removed.statusCode() == 204));
    assertEquals(1L, businessAuditCount(championship, "TEAM_CREATED"));
    assertEquals(
        updated.statusCode() == 200 ? 1L : 0L, businessAuditCount(championship, "TEAM_UPDATED"));
    assertEquals(
        removed.statusCode() == 204 ? 1L : 0L, businessAuditCount(championship, "TEAM_DELETED"));
    assertEquals(removed.statusCode() == 204 ? 0L : 1L, teamCount(category));
  }

  @Test
  void databaseEnforcesTeamScopeLengthUniquenessAndMigrationConstraints() {
    var owner = provision("team-constraints-owner");
    UUID championship = createChampionship(owner.token());
    UUID category = createCategory(owner.token(), championship, "Constraints");
    UUID team = createTeam(owner.token(), championship, category, "Valid team", "Create");
    assertDatabaseFailure(
        pool.preparedQuery(
                "INSERT INTO teams (id,championship_id,category_id,name,canonical_name,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,now(),now())")
            .execute(
                Tuple.of(
                    UUID.randomUUID(),
                    championship,
                    UUID.randomUUID(),
                    "Orphan team",
                    "orphan team")));
    assertDatabaseFailure(
        pool.preparedQuery(
                "INSERT INTO teams (id,championship_id,category_id,name,canonical_name,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,now(),now())")
            .execute(
                Tuple.of(UUID.randomUUID(), championship, category, "valid TEAM", "valid team")));
    assertDatabaseFailure(
        pool.preparedQuery("UPDATE teams SET championship_id=$1 WHERE id=$2")
            .execute(Tuple.of(UUID.randomUUID(), team)));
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
            .body(Map.of("name", "Team test " + UUID.randomUUID()))
            .post("/api/v1/championships")
            .then()
            .statusCode(201)
            .extract()
            .jsonPath()
            .getString("id"));
  }

  private UUID createCategory(String token, UUID championship, String name) {
    return UUID.fromString(
        given()
            .auth()
            .oauth2(token)
            .contentType(ContentType.JSON)
            .body(Map.of("name", name, "justification", "Category setup"))
            .post("/api/v1/championships/" + championship + "/categories")
            .then()
            .statusCode(201)
            .extract()
            .jsonPath()
            .getString("id"));
  }

  private UUID createTeam(
      String token, UUID championship, UUID category, String name, String reason) {
    return UUID.fromString(
        createTeamRequest(token, championship, category, name, reason)
            .then()
            .statusCode(201)
            .extract()
            .jsonPath()
            .getString("id"));
  }

  private Response createTeamRequest(
      String token, UUID championship, UUID category, String name, String reason) {
    return given()
        .auth()
        .oauth2(token)
        .contentType(ContentType.JSON)
        .body(Map.of("name", name, "justification", reason))
        .post(categoryTeamsPath(championship, category));
  }

  private Response list(String token, UUID championship, String query) {
    return given().auth().oauth2(token).get(teamsPath(championship) + query);
  }

  private Response getTeam(String token, UUID championship, UUID category, UUID team) {
    return given().auth().oauth2(token).get(teamPath(championship, category, team));
  }

  private Response update(
      String token,
      UUID championship,
      UUID category,
      UUID team,
      String etag,
      Map<String, Object> body) {
    var request = given().auth().oauth2(token).contentType(ContentType.JSON).body(body);
    if (etag != null) request.header("If-Match", etag);
    return request.patch(teamPath(championship, category, team));
  }

  private Response remove(
      String token, UUID championship, UUID category, UUID team, String etag, String reason) {
    var request =
        given()
            .auth()
            .oauth2(token)
            .contentType(ContentType.JSON)
            .body(Map.of("justification", reason));
    if (etag != null) request.header("If-Match", etag);
    return request.post(teamPath(championship, category, team) + "/removal");
  }

  private Response removeCategory(String token, UUID championship, UUID category) {
    return given()
        .auth()
        .oauth2(token)
        .contentType(ContentType.JSON)
        .header("If-Match", "\"0\"")
        .body(Map.of("justification", "Race removal"))
        .post("/api/v1/championships/" + championship + "/categories/" + category + "/removal");
  }

  private void addMember(UUID championship, UUID user) {
    pool.preparedQuery(
            "INSERT INTO championship_members (championship_id,user_id,role,created_at) VALUES ($1,$2,'COLLABORATOR',now())")
        .execute(Tuple.of(championship, user))
        .await()
        .indefinitely();
  }

  private void grant(String ownerToken, UUID championship, UUID user, String permission) {
    given()
        .auth()
        .oauth2(ownerToken)
        .contentType(ContentType.JSON)
        .header("If-Match", "\"0\"")
        .body(Map.of("permissions", List.of(permission), "justification", "Grant " + permission))
        .put("/api/v1/championships/" + championship + "/members/" + user + "/permissions")
        .then()
        .statusCode(200);
  }

  private Response updatePermissions(
      String token, UUID championship, UUID user, String etag, List<String> values, String reason) {
    return given()
        .auth()
        .oauth2(token)
        .contentType(ContentType.JSON)
        .header("If-Match", etag)
        .body(Map.of("permissions", values, "justification", reason))
        .put("/api/v1/championships/" + championship + "/members/" + user + "/permissions");
  }

  private Response getCategory(String token, UUID championship, UUID category) {
    return given()
        .auth()
        .oauth2(token)
        .get("/api/v1/championships/" + championship + "/categories/" + category);
  }

  private String teamsPath(UUID championship) {
    return "/api/v1/championships/" + championship + "/teams";
  }

  private String teamPath(UUID championship, UUID category, UUID team) {
    return categoryTeamsPath(championship, category) + "/" + team;
  }

  private String categoryTeamsPath(UUID championship, UUID category) {
    return "/api/v1/championships/" + championship + "/categories/" + category + "/teams";
  }

  private String token(String subject) {
    return Jwt.claims()
        .subject(subject)
        .issuer(ISSUER)
        .audience(Set.of(AUDIENCE))
        .expiresAt(Instant.now().plusSeconds(300))
        .sign();
  }

  private void installAuditRejector(String action) {
    execute(
        "CREATE OR REPLACE FUNCTION test_reject_team_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action = TG_ARGV[0] THEN RAISE EXCEPTION 'forced audit failure'; END IF; RETURN NEW; END $$");
    execute(
        "CREATE TRIGGER test_reject_team_audit BEFORE INSERT ON business_audit_events FOR EACH ROW EXECUTE FUNCTION test_reject_team_audit('"
            + action
            + "')");
  }

  private void removeAuditRejector() {
    execute("DROP TRIGGER IF EXISTS test_reject_team_audit ON business_audit_events");
    execute("DROP FUNCTION IF EXISTS test_reject_team_audit()");
  }

  private void assertProblem(Response response, int status) {
    assertEquals(status, response.statusCode(), response.asString());
    assertTrue(response.contentType().contains("application/problem+json"));
  }

  private void execute(String sql) {
    pool.query(sql).execute().await().indefinitely();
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

  private long businessAuditCount(UUID championship, String action) {
    return count(
        "SELECT count(*) FROM business_audit_events WHERE championship_id=$1 AND action=$2",
        Tuple.of(championship, action));
  }

  private long teamCount(UUID category) {
    return count("SELECT count(*) FROM teams WHERE category_id=$1", Tuple.of(category));
  }

  private long categoryCount(UUID championship) {
    return count(
        "SELECT count(*) FROM categories WHERE championship_id=$1", Tuple.of(championship));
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

  private void assertDatabaseFailure(io.smallrye.mutiny.Uni<?> operation) {
    assertThrows(RuntimeException.class, () -> operation.await().indefinitely());
  }

  private record Organizer(String token, UUID userId) {}
}
