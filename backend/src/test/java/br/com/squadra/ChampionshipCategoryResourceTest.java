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
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;

@QuarkusTest
@TestProfile(CategoryTestProfile.class)
@QuarkusTestResource(OidcWiremockTestResource.class)
class ChampionshipCategoryResourceTest {

  private static final String ISSUER = "https://server.example.com";
  private static final String AUDIENCE = "https://service.example.com";

  @Inject PgPool pool;

  @Test
  void categoryCrudIsScopedAndUsesPersistedIndependentGrants() {
    var owner = provision("category-crud-owner");
    var manager = provision("category-crud-manager");
    var readOnly = provision("category-crud-readonly");
    var teamManager = provision("category-crud-team-manager");
    var outsider = provision("category-crud-outsider");
    UUID championship = createChampionship(owner.token());
    addMember(championship, manager.userId());
    addMember(championship, readOnly.userId());
    addMember(championship, teamManager.userId());
    grant(owner.token(), championship, manager.userId(), "MANAGE_CATEGORIES");
    grant(owner.token(), championship, teamManager.userId(), "MANAGE_TEAMS");

    String path = categoriesPath(championship);
    assertProblem(given().get(path), 401);
    assertProblem(list(outsider.token(), championship, null), 404);

    UUID category =
        createCategory(owner.token(), championship, "Adulto feminino", "Cadastro inicial");
    getCategory(readOnly.token(), championship, category)
        .then()
        .statusCode(200)
        .body("name", org.hamcrest.Matchers.equalTo("Adulto feminino"))
        .body("teamCount", org.hamcrest.Matchers.equalTo(0));
    createCategory(manager.token(), championship, "Sub 18", "Cadastro da categoria");
    assertProblem(create(readOnly.token(), championship, "Forbidden", "reason"), 403);
    assertProblem(create(teamManager.token(), championship, "Wrong permission", "reason"), 403);
    assertProblem(getCategory(outsider.token(), championship, category), 404);
    assertProblem(getCategory(owner.token(), UUID.randomUUID(), category), 404);

    assertProblem(
        update(outsider.token(), championship, category, "bad", Map.of("name", "A")), 404);
    assertProblem(
        update(readOnly.token(), championship, category, "bad", Map.of("name", "A")), 403);
    assertProblem(update(owner.token(), championship, category, null, Map.of("name", "A")), 428);
    assertProblem(
        update(owner.token(), championship, category, "W/\"0\"", Map.of("name", "A")), 400);
    assertProblem(
        update(owner.token(), championship, category, "\"8\"", Map.of("name", "New")), 412);

    Response firstUpdate =
        update(
                owner.token(),
                championship,
                category,
                "\"0\"",
                Map.of("name", "  Adulto   Feminino  ", "justification", "Ajuste de capitalização"))
            .then()
            .statusCode(200)
            .header("ETag", "\"1\"")
            .body("name", org.hamcrest.Matchers.equalTo("Adulto Feminino"))
            .body("version", org.hamcrest.Matchers.equalTo(1))
            .extract()
            .response();
    assertEquals(1L, businessAuditCount(championship, "CATEGORY_UPDATED"));

    Response noOpUpdate =
        update(
                owner.token(),
                championship,
                category,
                firstUpdate.getHeader("ETag"),
                Map.of("name", " Adulto\tFeminino "))
            .then()
            .statusCode(200)
            .header("ETag", "\"1\"")
            .body("version", org.hamcrest.Matchers.equalTo(1))
            .extract()
            .response();
    assertEquals(1L, businessAuditCount(championship, "CATEGORY_UPDATED"));

    update(
            manager.token(),
            championship,
            category,
            noOpUpdate.getHeader("ETag"),
            Map.of("name", "Adulto Feminino II", "justification", " Ajuste aprovado "))
        .then()
        .statusCode(200)
        .header("ETag", "\"2\"")
        .body("version", org.hamcrest.Matchers.equalTo(2));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM business_audit_events WHERE resource_id=$1 AND action='CATEGORY_UPDATED' AND justification='Ajuste aprovado'",
            Tuple.of(category)));

    assertProblem(remove(owner.token(), championship, category, "\"2\"", " "), 422);
    assertProblem(remove(owner.token(), championship, category, "\"1\"", "reason"), 412);
    remove(owner.token(), championship, category, "\"2\"", "  Remoção aprovada  ")
        .then()
        .statusCode(204);
    assertProblem(getCategory(owner.token(), championship, category), 404);
    assertEquals(1L, businessAuditCount(championship, "CATEGORY_DELETED"));
    assertEquals(
        "Remoção aprovada",
        scalarString(
            "SELECT justification FROM business_audit_events WHERE resource_id=$1 AND action='CATEGORY_DELETED'",
            Tuple.of(category)));

    updatePermissions(
            owner.token(), championship, manager.userId(), "\"1\"", List.of(), "Permissão revogada")
        .then()
        .statusCode(200)
        .header("ETag", "\"2\"");
    assertProblem(create(manager.token(), championship, "Revoked", "reason"), 403);
    list(manager.token(), championship, null).then().statusCode(200);
  }

  @Test
  void namesNormalizeValidateUniquenessAndRemainChampionshipScoped() {
    var owner = provision("category-name-owner");
    var otherOwner = provision("category-name-other-owner");
    UUID championship = createChampionship(owner.token());
    UUID otherChampionship = createChampionship(otherOwner.token());

    UUID first =
        createCategory(owner.token(), championship, "  Ação   Feminina ", "Criar categoria");
    getCategory(owner.token(), championship, first)
        .then()
        .statusCode(200)
        .body("name", org.hamcrest.Matchers.equalTo("Ação Feminina"));
    assertProblem(create(owner.token(), championship, "ação feminina", "reason"), 409);
    assertProblem(create(owner.token(), championship, "x", "reason"), 422);
    assertProblem(create(owner.token(), championship, "x".repeat(61), "reason"), 422);
    assertProblem(create(owner.token(), championship, "  ", "reason"), 422);
    assertProblem(create(owner.token(), championship, "Outra", " "), 422);
    assertProblem(create(owner.token(), championship, "Outra", "r".repeat(501)), 422);
    assertProblem(
        create(owner.token(), championship, "Outra", "reason", Map.of("published", true)), 400);
    assertEquals(
        201,
        create(owner.token(), championship, "Acao Feminina", "Acentos são distintos").statusCode());

    UUID sameName =
        createCategory(otherOwner.token(), otherChampionship, "Ação Feminina", "Outra competição");
    assertFalse(first.equals(sameName));
    assertEquals(2L, categoryCount(championship));
    assertEquals(1L, categoryCount(otherChampionship));
  }

  @Test
  void concurrentDuplicateCreationAndUpdatesAreSerializedByPostgresAndVersioning() {
    var owner = provision("category-concurrency-owner");
    UUID championship = createChampionship(owner.token());

    var firstCreate =
        CompletableFuture.supplyAsync(
            () -> create(owner.token(), championship, "Concurrent category", "Create A"));
    var secondCreate =
        CompletableFuture.supplyAsync(
            () -> create(owner.token(), championship, " concurrent   CATEGORY ", "Create B"));
    Response firstCreated = firstCreate.join();
    Response secondCreated = secondCreate.join();
    assertTrue(
        Set.of(firstCreated.statusCode(), secondCreated.statusCode()).equals(Set.of(201, 409)));
    assertEquals(1L, categoryCount(championship));
    assertEquals(1L, businessAuditCount(championship, "CATEGORY_CREATED"));

    UUID category =
        UUID.fromString(
            (firstCreated.statusCode() == 201 ? firstCreated : secondCreated)
                .jsonPath()
                .getString("id"));
    var firstUpdate =
        CompletableFuture.supplyAsync(() ->
            update(
                owner.token(),
                championship,
                category,
                "\"0\"",
                Map.of("name", "First update", "justification", "First")));
    var secondUpdate =
        CompletableFuture.supplyAsync(() ->
            update(
                owner.token(),
                championship,
                category,
                "\"0\"",
                Map.of("name", "Second update", "justification", "Second")));
    Response firstUpdated = firstUpdate.join();
    Response secondUpdated = secondUpdate.join();
    assertTrue(
        Set.of(firstUpdated.statusCode(), secondUpdated.statusCode()).equals(Set.of(200, 412)));
    assertEquals(1L, businessAuditCount(championship, "CATEGORY_UPDATED"));
  }

  @Test
  void listsAlphabeticallyWithBoundedStableCursorAndLiteralPartialSearch() {
    var owner = provision("category-list-owner");
    UUID championship = createChampionship(owner.token());
    for (int index = 0; index < 22; index++) {
      createCategory(
          owner.token(), championship, String.format("Categoria %02d", index), "Cadastro");
    }
    UUID literalId = createCategory(owner.token(), championship, "A_10% Grupo", "Cadastro");
    createCategory(owner.token(), championship, "Liga\\A", "Cadastro");

    Response first = list(owner.token(), championship, "?limit=20");
    first.then().statusCode(200).body("items.size()", org.hamcrest.Matchers.equalTo(20));
    String cursor = first.jsonPath().getString("nextCursor");
    assertTrue(cursor != null && !cursor.isBlank());
    Response second = list(owner.token(), championship, "?limit=20&cursor=" + cursor);
    second.then().statusCode(200).body("items.size()", org.hamcrest.Matchers.equalTo(4));
    List<String> firstIds = first.jsonPath().getList("items.id", String.class);
    List<String> secondIds = second.jsonPath().getList("items.id", String.class);
    ArrayList<String> allIds = new ArrayList<>(firstIds);
    allIds.addAll(secondIds);
    assertEquals(24, allIds.size());
    assertEquals(24, allIds.stream().distinct().count());
    assertEquals("A_10% Grupo", first.jsonPath().getString("items[0].name"));

    list(owner.token(), championship, "?q=CATEGORIA")
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(20));
    search(owner.token(), championship, "%")
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(1))
        .body("items[0].id", org.hamcrest.Matchers.equalTo(literalId.toString()));
    search(owner.token(), championship, "_10%")
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(1));
    search(owner.token(), championship, "\\")
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(1));
    assertProblem(search(owner.token(), championship, "  "), 400);
    assertProblem(list(owner.token(), championship, "?limit=101"), 400);
    assertProblem(list(owner.token(), championship, "?cursor=broken"), 400);
    assertProblem(list(owner.token(), championship, "?q=cat&cursor=" + cursor), 400);
  }

  @Test
  void auditFailureRollsBackCategoryCreationAndDependentDeletionIsRestricted() {
    var owner = provision("category-rollback-owner");
    UUID championship = createChampionship(owner.token());

    execute(
        "CREATE OR REPLACE FUNCTION test_reject_category_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action = 'CATEGORY_CREATED' THEN RAISE EXCEPTION 'forced audit failure'; END IF; RETURN NEW; END $$");
    execute(
        "CREATE TRIGGER test_reject_category_audit BEFORE INSERT ON business_audit_events FOR EACH ROW EXECUTE FUNCTION test_reject_category_audit()");
    try {
      assertProblem(create(owner.token(), championship, "Rollback category", "reason"), 500);
      assertEquals(0L, categoryCount(championship));
      assertEquals(0L, businessAuditCount(championship, "CATEGORY_CREATED"));
    } finally {
      execute("DROP TRIGGER IF EXISTS test_reject_category_audit ON business_audit_events");
      execute("DROP FUNCTION IF EXISTS test_reject_category_audit()");
    }

    UUID category = createCategory(owner.token(), championship, "Dependent category", "reason");
    execute(
        "CREATE TABLE test_category_dependency (id UUID PRIMARY KEY, category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT)");
    execute(
        "INSERT INTO test_category_dependency (id, category_id) VALUES ('"
            + UUID.randomUUID()
            + "', '"
            + category
            + "')");
    try {
      assertProblem(remove(owner.token(), championship, category, "\"0\"", "Dependent"), 409);
      assertEquals(1L, categoryCount(championship));
      assertEquals(0L, businessAuditCount(championship, "CATEGORY_DELETED"));
    } finally {
      execute("DROP TABLE IF EXISTS test_category_dependency");
    }
  }

  @Test
  void auditFailureRollsBackCategoryUpdatesAndDeletions() {
    var owner = provision("category-mutation-audit-rollback-owner");
    UUID championship = createChampionship(owner.token());
    UUID category = createCategory(owner.token(), championship, "Original category", "Created");

    execute(
        "CREATE OR REPLACE FUNCTION test_reject_category_action() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action = TG_ARGV[0] THEN RAISE EXCEPTION 'forced audit failure'; END IF; RETURN NEW; END $$");
    execute(
        "CREATE TRIGGER test_reject_category_update_audit BEFORE INSERT ON business_audit_events FOR EACH ROW EXECUTE FUNCTION test_reject_category_action('CATEGORY_UPDATED')");
    try {
      assertProblem(
          update(
              owner.token(),
              championship,
              category,
              "\"0\"",
              Map.of("name", "Uncommitted category", "justification", "Update")),
          500);
      assertEquals(
          "Original category",
          scalarString("SELECT name FROM categories WHERE id=$1", Tuple.of(category)));
      assertEquals(0L, businessAuditCount(championship, "CATEGORY_UPDATED"));
    } finally {
      execute("DROP TRIGGER IF EXISTS test_reject_category_update_audit ON business_audit_events");
      execute("DROP FUNCTION IF EXISTS test_reject_category_action()");
    }

    execute(
        "CREATE OR REPLACE FUNCTION test_reject_category_action() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action = TG_ARGV[0] THEN RAISE EXCEPTION 'forced audit failure'; END IF; RETURN NEW; END $$");
    execute(
        "CREATE TRIGGER test_reject_category_delete_audit BEFORE INSERT ON business_audit_events FOR EACH ROW EXECUTE FUNCTION test_reject_category_action('CATEGORY_DELETED')");
    try {
      assertProblem(remove(owner.token(), championship, category, "\"0\"", "Delete"), 500);
      assertEquals(1L, categoryCount(championship));
      assertEquals(0L, businessAuditCount(championship, "CATEGORY_DELETED"));
    } finally {
      execute("DROP TRIGGER IF EXISTS test_reject_category_delete_audit ON business_audit_events");
      execute("DROP FUNCTION IF EXISTS test_reject_category_action()");
    }
  }

  @Test
  void categoryAuditIsAppendOnlyAndDatabaseEnforcesLengthUniquenessAndScope() {
    var owner = provision("category-constraint-owner");
    UUID championship = createChampionship(owner.token());
    UUID category = createCategory(owner.token(), championship, "Boundaries", "reason");

    assertDatabaseFailure(
        pool.preparedQuery(
                "UPDATE business_audit_events SET justification='changed' WHERE resource_id=$1")
            .execute(Tuple.of(category)));
    assertDatabaseFailure(
        pool.preparedQuery("DELETE FROM business_audit_events WHERE resource_id=$1")
            .execute(Tuple.of(category)));
    assertDatabaseFailure(pool.query("TRUNCATE business_audit_events").execute());
    assertDatabaseFailure(
        pool.preparedQuery(
                "INSERT INTO categories (id, championship_id, name, canonical_name, created_at, updated_at) VALUES ($1,$2,$3,$4,now(),now())")
            .execute(Tuple.of(UUID.randomUUID(), championship, "Boundaries", "boundaries")));
    assertDatabaseFailure(
        pool.preparedQuery(
                "INSERT INTO categories (id, championship_id, name, canonical_name, created_at, updated_at) VALUES ($1,$2,$3,$4,now(),now())")
            .execute(Tuple.of(UUID.randomUUID(), championship, "X", "x")));
    assertDatabaseFailure(
        pool.preparedQuery(
                "INSERT INTO categories (id, championship_id, name, canonical_name, created_at, updated_at) VALUES ($1,$2,$3,$4,now(),now())")
            .execute(
                Tuple.of(UUID.randomUUID(), UUID.randomUUID(), "Invalid scope", "invalid scope")));
    assertEquals(1L, businessAuditCount(championship, "CATEGORY_CREATED"));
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
            .body(Map.of("name", "Category test " + UUID.randomUUID()))
            .post("/api/v1/championships")
            .then()
            .statusCode(201)
            .extract()
            .jsonPath()
            .getString("id"));
  }

  private void addMember(UUID championshipId, UUID userId) {
    pool.preparedQuery(
            "INSERT INTO championship_members (championship_id,user_id,role,created_at) VALUES ($1,$2,'COLLABORATOR',now())")
        .execute(Tuple.of(championshipId, userId))
        .await()
        .indefinitely();
  }

  private void grant(String ownerToken, UUID championship, UUID userId, String permission) {
    given()
        .auth()
        .oauth2(ownerToken)
        .contentType(ContentType.JSON)
        .header("If-Match", "\"0\"")
        .body(
            Map.of(
                "permissions",
                List.of(permission),
                "justification",
                "Grant permission for category regression test"))
        .put("/api/v1/championships/" + championship + "/members/" + userId + "/permissions")
        .then()
        .statusCode(200)
        .body("effectivePermissions", org.hamcrest.Matchers.hasItem(permission));
  }

  private Response updatePermissions(
      String ownerToken,
      UUID championship,
      UUID userId,
      String etag,
      List<String> permissions,
      String justification) {
    return given()
        .auth()
        .oauth2(ownerToken)
        .contentType(ContentType.JSON)
        .header("If-Match", etag)
        .body(Map.of("permissions", permissions, "justification", justification))
        .put("/api/v1/championships/" + championship + "/members/" + userId + "/permissions");
  }

  private UUID createCategory(String token, UUID championship, String name, String justification) {
    return UUID.fromString(
        create(token, championship, name, justification)
            .then()
            .statusCode(201)
            .extract()
            .jsonPath()
            .getString("id"));
  }

  private Response create(String token, UUID championship, String name, String justification) {
    return create(token, championship, name, justification, Map.of());
  }

  private Response create(
      String token,
      UUID championship,
      String name,
      String justification,
      Map<String, Object> extraFields) {
    var body = new java.util.LinkedHashMap<String, Object>();
    body.put("name", name);
    body.put("justification", justification);
    body.putAll(extraFields);
    return given()
        .auth()
        .oauth2(token)
        .contentType(ContentType.JSON)
        .body(body)
        .post(categoriesPath(championship));
  }

  private Response list(String token, UUID championship, String query) {
    return given()
        .auth()
        .oauth2(token)
        .accept(ContentType.JSON)
        .get(categoriesPath(championship) + (query == null ? "" : query));
  }

  private Response search(String token, UUID championship, String query) {
    return given()
        .auth()
        .oauth2(token)
        .accept(ContentType.JSON)
        .queryParam("q", query)
        .get(categoriesPath(championship));
  }

  private Response getCategory(String token, UUID championship, UUID category) {
    return given().auth().oauth2(token).get(categoriesPath(championship) + "/" + category);
  }

  private Response update(
      String token, UUID championship, UUID category, String etag, Map<String, Object> body) {
    var request = given().auth().oauth2(token).contentType(ContentType.JSON).body(body);
    if (etag != null) request.header("If-Match", etag);
    return request.patch(categoriesPath(championship) + "/" + category);
  }

  private Response remove(
      String token, UUID championship, UUID category, String etag, String justification) {
    var request =
        given()
            .auth()
            .oauth2(token)
            .contentType(ContentType.JSON)
            .body(Map.of("justification", justification));
    if (etag != null) request.header("If-Match", etag);
    return request.post(categoriesPath(championship) + "/" + category + "/removal");
  }

  private String categoriesPath(UUID championship) {
    return "/api/v1/championships/" + championship + "/categories";
  }

  private String token(String subject) {
    return Jwt.claims()
        .subject(subject)
        .issuer(ISSUER)
        .audience(Set.of(AUDIENCE))
        .expiresAt(Instant.now().plusSeconds(300))
        .sign();
  }

  private long categoryCount(UUID championship) {
    return count(
        "SELECT count(*) FROM categories WHERE championship_id=$1", Tuple.of(championship));
  }

  private long businessAuditCount(UUID championship, String action) {
    return count(
        "SELECT count(*) FROM business_audit_events WHERE championship_id=$1 AND action=$2",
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

  private void assertDatabaseFailure(io.smallrye.mutiny.Uni<?> command) {
    try {
      command.await().indefinitely();
      throw new AssertionError("Expected PostgreSQL to reject the operation");
    } catch (RuntimeException expected) {
      assertFalse(
          expected.getMessage() != null && expected.getMessage().contains("Expected PostgreSQL"));
    }
  }

  private void assertProblem(Response response, int status) {
    response.then().statusCode(status).contentType("application/problem+json");
  }

  private record Organizer(String token, UUID userId) {}
}
