package br.com.squadra;

import static io.restassured.RestAssured.given;
import static org.junit.jupiter.api.Assertions.assertEquals;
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
class ChampionshipAthleteResourceTest {

  private static final String ISSUER = "https://server.example.com";
  private static final String AUDIENCE = "https://service.example.com";

  @Inject PgPool pool;

  @Test
  void provisionsAndManagesAthletesWithScopedAuthorizationAndDuplicateConfirmation() {
    var owner = provision("athlete-contract-owner");
    var manager = provision("athlete-contract-manager");
    var reader = provision("athlete-contract-reader");
    var outsider = provision("athlete-contract-outsider");
    UUID championship = createChampionship(owner.token());
    UUID otherChampionship = createChampionship(owner.token());
    addMember(championship, manager.userId());
    addMember(championship, reader.userId());
    grant(owner.token(), championship, manager.userId());

    assertProblem(given().get(athletesPath(championship)), 401);
    assertProblem(list(outsider.token(), championship, ""), 404);
    assertProblem(create(reader.token(), championship, "Read only", "Cadastro", false), 403);
    assertProblem(
        create(manager.token(), otherChampionship, "Sem vínculo", "Cadastro", false), 404);
    assertProblem(create(owner.token(), championship, "x", "Cadastro", false), 400);
    assertProblem(create(owner.token(), championship, "Nome válido", " ", false), 400);
    assertProblem(
        update(reader.token(), championship, UUID.randomUUID(), "bad", "Pessoa", "Motivo"), 403);

    Response created =
        create(owner.token(), championship, "  Ana\t Souza  ", "Cadastro manual", false);
    created
        .then()
        .statusCode(201)
        .header("ETag", "\"0\"")
        .body("fullName", org.hamcrest.Matchers.equalTo("Ana Souza"))
        .body("version", org.hamcrest.Matchers.equalTo(0))
        .body("publicRosterAuthorized", org.hamcrest.Matchers.equalTo(false))
        .body("currentAssociations.size()", org.hamcrest.Matchers.equalTo(0));
    UUID athleteId = UUID.fromString(created.jsonPath().getString("id"));
    assertEquals(1L, auditCount(championship, "ATHLETE_CREATED"));
    assertEquals(
        "ATHLETE",
        scalarString(
            "SELECT resource_type FROM business_audit_events WHERE resource_id=$1",
            Tuple.of(athleteId)));
    assertTrue(
        !scalarString(
                "SELECT before_after::text FROM business_audit_events WHERE resource_id=$1",
                Tuple.of(athleteId))
            .contains("Ana Souza"));

    Response duplicate = create(manager.token(), championship, "ANA  SOUZA", "Homônima", false);
    duplicate
        .then()
        .statusCode(409)
        .contentType("application/problem+json")
        .body("code", org.hamcrest.Matchers.equalTo("POSSIBLE_DUPLICATE_REQUIRES_CONFIRMATION"))
        .body("candidates.size()", org.hamcrest.Matchers.equalTo(1))
        .body("candidates[0].id", org.hamcrest.Matchers.equalTo(athleteId.toString()));
    create(manager.token(), championship, "ANA  SOUZA", "Homônima legítima", true)
        .then()
        .statusCode(201);
    create(owner.token(), otherChampionship, "Ana Souza", "Outro campeonato", false)
        .then()
        .statusCode(201);
    create(owner.token(), championship, "  AÇÃO   FERREIRA  ", "Cadastro com acentos", false)
        .then()
        .statusCode(201)
        .body("fullName", org.hamcrest.Matchers.equalTo("AÇÃO FERREIRA"));
    create(manager.token(), championship, "ação ferreira", "Homônima", false)
        .then()
        .statusCode(409)
        .body("code", org.hamcrest.Matchers.equalTo("POSSIBLE_DUPLICATE_REQUIRES_CONFIRMATION"));
    assertEquals(3L, athleteCount(championship));

    getAthlete(reader.token(), championship, athleteId)
        .then()
        .statusCode(200)
        .body("fullName", org.hamcrest.Matchers.equalTo("Ana Souza"))
        .body("publicRosterAuthorized", org.hamcrest.Matchers.equalTo(false));
    assertProblem(getAthlete(outsider.token(), championship, athleteId), 404);
    assertProblem(getAthlete(owner.token(), otherChampionship, athleteId), 404);
    updatePermissions(
            owner.token(), championship, manager.userId(), "\"1\"", List.of(), "Revogação de grant")
        .then()
        .statusCode(200)
        .header("ETag", "\"2\"");
    assertProblem(
        create(manager.token(), championship, "Outra atleta", "Após revogação", false), 403);
    getAthlete(manager.token(), championship, athleteId).then().statusCode(200);
    given()
        .auth()
        .oauth2(owner.token())
        .contentType(ContentType.JSON)
        .body(Map.of("fullName", "Outra", "justification", "Cadastro", "email", "não permitido"))
        .post(athletesPath(championship))
        .then()
        .statusCode(400);
  }

  @Test
  void searchesWithBoundedStableCursorAndUsesCommittedIfMatchVersions() {
    var owner = provision("athlete-pagination-owner");
    UUID championship = createChampionship(owner.token());
    for (int index = 0; index < 22; index++) {
      create(owner.token(), championship, String.format("Jogadora %02d", index), "Cadastro", false)
          .then()
          .statusCode(201);
    }
    create(owner.token(), championship, "A_10% atleta", "Cadastro", false).then().statusCode(201);

    Response first = list(owner.token(), championship, "?limit=20");
    first.then().statusCode(200).body("items.size()", org.hamcrest.Matchers.equalTo(20));
    String cursor = first.jsonPath().getString("nextCursor");
    Response second = list(owner.token(), championship, "?limit=20&cursor=" + cursor);
    second.then().statusCode(200).body("items.size()", org.hamcrest.Matchers.equalTo(3));
    List<String> ids = new ArrayList<>(first.jsonPath().getList("items.id", String.class));
    ids.addAll(second.jsonPath().getList("items.id", String.class));
    assertEquals(23, ids.stream().distinct().count());
    list(owner.token(), championship, "?limit=101").then().statusCode(400);
    list(owner.token(), championship, "?cursor=broken").then().statusCode(400);
    given()
        .auth()
        .oauth2(owner.token())
        .queryParam("q", "%")
        .get(athletesPath(championship))
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(1))
        .body("items[0].fullName", org.hamcrest.Matchers.equalTo("A_10% atleta"));

    UUID athleteId = UUID.fromString(first.jsonPath().getString("items[0].id"));
    Response firstUpdate =
        update(
                owner.token(),
                championship,
                athleteId,
                "\"0\"",
                "Jogadora 00 titular",
                "Correção de nome")
            .then()
            .statusCode(200)
            .header("ETag", "\"1\"")
            .body("version", org.hamcrest.Matchers.equalTo(1))
            .extract()
            .response();
    update(
            owner.token(),
            championship,
            athleteId,
            firstUpdate.getHeader("ETag"),
            "Jogadora 00 titular II",
            "Ajuste confirmado")
        .then()
        .statusCode(200)
        .header("ETag", "\"2\"")
        .body("version", org.hamcrest.Matchers.equalTo(2));
    update(owner.token(), championship, athleteId, "\"0\"", "Sobrescrita", "Motivo")
        .then()
        .statusCode(412);
    assertProblem(update(owner.token(), championship, athleteId, null, "Nome novo", "Motivo"), 428);
    assertProblem(
        update(owner.token(), championship, athleteId, "W/\"2\"", "Nome novo", "Motivo"), 400);
    long beforeNoOp = auditCount(championship, "ATHLETE_UPDATED");
    update(owner.token(), championship, athleteId, "\"2\"", " Jogadora   00 titular II ", null)
        .then()
        .statusCode(200)
        .header("ETag", "\"2\"");
    assertEquals(beforeNoOp, auditCount(championship, "ATHLETE_UPDATED"));
  }

  @Test
  void managesPublicAuthorizationWithExplicitAdultAttestationsAuditAndIsolation() {
    var owner = provision("athlete-authorization-owner");
    var manager = provision("athlete-authorization-manager");
    var reader = provision("athlete-authorization-reader");
    var outsider = provision("athlete-authorization-outsider");
    UUID championship = createChampionship(owner.token());
    UUID otherChampionship = createChampionship(owner.token());
    addMember(championship, manager.userId());
    addMember(championship, reader.userId());
    grant(owner.token(), championship, manager.userId());
    UUID athleteId =
        UUID.fromString(
            create(owner.token(), championship, "Ana Souza", "Cadastro", false)
                .then()
                .statusCode(201)
                .extract()
                .jsonPath()
                .getString("id"));

    assertEquals(
        false,
        getAthlete(owner.token(), championship, athleteId)
            .then()
            .statusCode(200)
            .extract()
            .jsonPath()
            .getBoolean("publicRosterAuthorized"));
    assertProblem(
        updatePublicAuthorization(
            outsider.token(), championship, athleteId, "bad", true, true, true, "Cadastro"),
        404);
    assertProblem(
        updatePublicAuthorization(
            reader.token(), championship, athleteId, "bad", true, true, true, "Cadastro"),
        403);
    assertProblem(
        updatePublicAuthorization(
            owner.token(), otherChampionship, athleteId, "\"0\"", true, true, true, "Cadastro"),
        404);

    updatePublicAuthorization(
            owner.token(), championship, athleteId, "\"0\"", true, false, true, "Cadastro")
        .then()
        .statusCode(400)
        .body("code", org.hamcrest.Matchers.equalTo("PUBLIC_AUTHORIZATION_ATTESTATION_REQUIRED"));
    assertProblem(
        updatePublicAuthorization(
            owner.token(), championship, athleteId, null, true, true, true, "Cadastro"),
        428);
    assertProblem(
        updatePublicAuthorization(
            owner.token(), championship, athleteId, "W/\"0\"", true, true, true, "Cadastro"),
        400);

    Response grant =
        updatePublicAuthorization(
            owner.token(),
            championship,
            athleteId,
            "\"0\"",
            true,
            true,
            true,
            "Autorização pública adulta obtida");
    grant
        .then()
        .statusCode(200)
        .header("ETag", "\"1\"")
        .body("athleteId", org.hamcrest.Matchers.equalTo(athleteId.toString()))
        .body("authorized", org.hamcrest.Matchers.equalTo(true))
        .body("version", org.hamcrest.Matchers.equalTo(1));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM athletes WHERE id=$1 AND public_roster_authorized=true AND public_roster_authorization_changed_by=$2 AND public_roster_authorization_changed_at IS NOT NULL",
            Tuple.of(athleteId, owner.userId())));
    assertEquals(1L, auditCount(championship, "PUBLIC_ROSTER_AUTHORIZATION_GRANTED"));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM business_audit_events WHERE resource_id=$1 AND actor_user_id=$2 AND before_after::text LIKE '%publicRosterAuthorized%' AND before_after::text NOT LIKE '%true%' AND before_after::text NOT LIKE '%false%'",
            Tuple.of(athleteId, owner.userId())));

    Response noOpGrant =
        updatePublicAuthorization(
            manager.token(), championship, athleteId, "\"1\"", true, null, null, null);
    noOpGrant.then().statusCode(200).header("ETag", "\"1\"");
    assertEquals(1L, auditCount(championship, "PUBLIC_ROSTER_AUTHORIZATION_GRANTED"));

    assertProblem(
        updatePublicAuthorization(
            manager.token(), championship, athleteId, "\"1\"", false, null, null, null),
        400);
    Response revoked =
        updatePublicAuthorization(
            manager.token(),
            championship,
            athleteId,
            "\"1\"",
            false,
            null,
            null,
            "Pedido recebido");
    revoked
        .then()
        .statusCode(200)
        .header("ETag", "\"2\"")
        .body("authorized", org.hamcrest.Matchers.equalTo(false));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM athletes WHERE id=$1 AND public_roster_authorized=false AND public_roster_authorization_changed_by=$2 AND public_roster_authorization_changed_at IS NOT NULL AND version=2",
            Tuple.of(athleteId, manager.userId())));
    assertEquals(1L, auditCount(championship, "PUBLIC_ROSTER_AUTHORIZATION_REVOKED"));
    updatePublicAuthorization(
            manager.token(), championship, athleteId, "\"2\"", false, null, null, null)
        .then()
        .statusCode(200)
        .header("ETag", "\"2\"");
    assertEquals(1L, auditCount(championship, "PUBLIC_ROSTER_AUTHORIZATION_REVOKED"));
    assertProblem(
        updatePublicAuthorization(
            owner.token(), championship, athleteId, "\"0\"", true, true, true, "Cadastro"),
        412);

    execute(
        "CREATE OR REPLACE FUNCTION test_reject_public_authorization_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action = 'PUBLIC_ROSTER_AUTHORIZATION_GRANTED' THEN RAISE EXCEPTION 'forced audit failure'; END IF; RETURN NEW; END $$");
    execute(
        "CREATE TRIGGER test_reject_public_authorization_audit BEFORE INSERT ON business_audit_events FOR EACH ROW EXECUTE FUNCTION test_reject_public_authorization_audit()");
    try {
      assertProblem(
          updatePublicAuthorization(
              owner.token(),
              championship,
              athleteId,
              "\"2\"",
              true,
              true,
              true,
              "Concessão para teste de rollback"),
          500);
      assertEquals(
          1L,
          count(
              "SELECT count(*) FROM athletes WHERE id=$1 AND public_roster_authorized=false AND version=2",
              Tuple.of(athleteId)));
      assertEquals(1L, auditCount(championship, "PUBLIC_ROSTER_AUTHORIZATION_GRANTED"));
    } finally {
      execute(
          "DROP TRIGGER IF EXISTS test_reject_public_authorization_audit ON business_audit_events");
      execute("DROP FUNCTION IF EXISTS test_reject_public_authorization_audit()");
    }
  }

  @Test
  void postgresRequiresConsistentPublicAuthorizationActorAndTimestamp() {
    var owner = provision("athlete-authorization-constraint-owner");
    UUID championship = createChampionship(owner.token());
    UUID athleteId =
        UUID.fromString(
            create(owner.token(), championship, "Atleta privada", "Cadastro", false)
                .then()
                .statusCode(201)
                .extract()
                .jsonPath()
                .getString("id"));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM athletes WHERE id=$1 AND public_roster_authorized=false AND public_roster_authorization_changed_by IS NULL AND public_roster_authorization_changed_at IS NULL",
            Tuple.of(athleteId)));

    assertDatabaseFailure(
        pool.preparedQuery("UPDATE athletes SET public_roster_authorized=true WHERE id=$1")
            .execute(Tuple.of(athleteId)));
    assertDatabaseFailure(
        pool.preparedQuery(
                "UPDATE athletes SET public_roster_authorization_changed_by=$2 WHERE id=$1")
            .execute(Tuple.of(athleteId, owner.userId())));
    assertDatabaseFailure(
        pool.preparedQuery(
                "UPDATE athletes SET public_roster_authorization_changed_at=now() WHERE id=$1")
            .execute(Tuple.of(athleteId)));
  }

  @Test
  void serializesEquivalentNameCreationAndRollsBackAuditedMutations() {
    var owner = provision("athlete-concurrent-owner");
    UUID championship = createChampionship(owner.token());
    var first =
        CompletableFuture.supplyAsync(() ->
            create(owner.token(), championship, "  Jogadora   Paralela ", "Cadastro A", false));
    var second =
        CompletableFuture.supplyAsync(
            () -> create(owner.token(), championship, "jogadora paralela", "Cadastro B", false));
    Response firstResponse = first.join();
    Response secondResponse = second.join();
    assertTrue(
        Set.of(firstResponse.statusCode(), secondResponse.statusCode()).equals(Set.of(201, 409)));
    assertEquals(1L, athleteCount(championship));
    assertEquals(1L, auditCount(championship, "ATHLETE_CREATED"));
    UUID athleteId =
        UUID.fromString(
            (firstResponse.statusCode() == 201 ? firstResponse : secondResponse)
                .jsonPath()
                .getString("id"));
    String persistedName =
        scalarString("SELECT full_name FROM athletes WHERE id=$1", Tuple.of(athleteId));

    execute(
        "CREATE OR REPLACE FUNCTION test_reject_athlete_action() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action = TG_ARGV[0] THEN RAISE EXCEPTION 'forced audit failure'; END IF; RETURN NEW; END $$");
    execute(
        "CREATE TRIGGER test_reject_athlete_update_audit BEFORE INSERT ON business_audit_events FOR EACH ROW EXECUTE FUNCTION test_reject_athlete_action('ATHLETE_UPDATED')");
    try {
      assertProblem(
          update(
              owner.token(),
              championship,
              athleteId,
              "\"0\"",
              "Nome não confirmado",
              "Atualização"),
          500);
      assertEquals(
          persistedName,
          scalarString("SELECT full_name FROM athletes WHERE id=$1", Tuple.of(athleteId)));
      assertEquals(0L, auditCount(championship, "ATHLETE_UPDATED"));
    } finally {
      execute("DROP TRIGGER IF EXISTS test_reject_athlete_update_audit ON business_audit_events");
      execute("DROP FUNCTION IF EXISTS test_reject_athlete_action()");
    }

    execute(
        "CREATE OR REPLACE FUNCTION test_reject_athlete_action() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action = TG_ARGV[0] THEN RAISE EXCEPTION 'forced audit failure'; END IF; RETURN NEW; END $$");
    execute(
        "CREATE TRIGGER test_reject_athlete_delete_audit BEFORE INSERT ON business_audit_events FOR EACH ROW EXECUTE FUNCTION test_reject_athlete_action('ATHLETE_DELETED')");
    try {
      assertProblem(remove(owner.token(), championship, athleteId, "\"0\"", "Remoção teste"), 500);
      assertEquals(1L, athleteCount(championship));
      assertEquals(0L, auditCount(championship, "ATHLETE_DELETED"));
    } finally {
      execute("DROP TRIGGER IF EXISTS test_reject_athlete_delete_audit ON business_audit_events");
      execute("DROP FUNCTION IF EXISTS test_reject_athlete_action()");
    }

    remove(owner.token(), championship, athleteId, "\"0\"", "Cadastro removido")
        .then()
        .statusCode(204);
    assertEquals(0L, athleteCount(championship));
    assertEquals(1L, auditCount(championship, "ATHLETE_DELETED"));
    assertProblem(getAthlete(owner.token(), championship, athleteId), 404);
  }

  @Test
  void postgresEnforcesAthleteLengthCanonicalNameAndChampionshipForeignKey() {
    var owner = provision("athlete-constraint-owner");
    UUID championship = createChampionship(owner.token());
    assertDatabaseFailure(
        pool.preparedQuery(
                "INSERT INTO athletes (id,championship_id,full_name,canonical_name,created_at,updated_at) VALUES ($1,$2,$3,$4,now(),now())")
            .execute(Tuple.of(UUID.randomUUID(), championship, "x".repeat(121), "x".repeat(121))));
    assertDatabaseFailure(
        pool.preparedQuery(
                "INSERT INTO athletes (id,championship_id,full_name,canonical_name,created_at,updated_at) VALUES ($1,$2,$3,$4,now(),now())")
            .execute(Tuple.of(UUID.randomUUID(), championship, "Ana Souza", "different")));
    assertDatabaseFailure(
        pool.preparedQuery(
                "INSERT INTO athletes (id,championship_id,full_name,canonical_name,created_at,updated_at) VALUES ($1,$2,$3,$4,now(),now())")
            .execute(Tuple.of(UUID.randomUUID(), UUID.randomUUID(), "Ana Souza", "ana souza")));
    assertEquals(0L, athleteCount(championship));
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
            .body(Map.of("name", "Athlete test " + UUID.randomUUID()))
            .post("/api/v1/championships")
            .then()
            .statusCode(201)
            .extract()
            .jsonPath()
            .getString("id"));
  }

  private void addMember(UUID championship, UUID userId) {
    pool.preparedQuery(
            "INSERT INTO championship_members (championship_id,user_id,role,created_at,updated_at,version) VALUES ($1,$2,'COLLABORATOR',now(),now(),0)")
        .execute(Tuple.of(championship, userId))
        .await()
        .indefinitely();
  }

  private void grant(String ownerToken, UUID championship, UUID userId) {
    given()
        .auth()
        .oauth2(ownerToken)
        .contentType(ContentType.JSON)
        .header("If-Match", "\"0\"")
        .body(
            Map.of(
                "permissions",
                List.of("MANAGE_ATHLETES"),
                "justification",
                "Permissão para testes de atletas"))
        .put("/api/v1/championships/" + championship + "/members/" + userId + "/permissions")
        .then()
        .statusCode(200)
        .body("permissions", org.hamcrest.Matchers.hasItem("MANAGE_ATHLETES"))
        .body("effectivePermissions", org.hamcrest.Matchers.hasItem("MANAGE_ATHLETES"));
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

  private Response create(
      String token, UUID championship, String name, String justification, boolean confirm) {
    return given()
        .auth()
        .oauth2(token)
        .contentType(ContentType.JSON)
        .body(
            Map.of(
                "fullName", name,
                "justification", justification,
                "confirmEquivalentName", confirm))
        .post(athletesPath(championship));
  }

  private Response list(String token, UUID championship, String query) {
    return given()
        .auth()
        .oauth2(token)
        .accept(ContentType.JSON)
        .get(athletesPath(championship) + query);
  }

  private Response getAthlete(String token, UUID championship, UUID athlete) {
    return given().auth().oauth2(token).get(athletesPath(championship) + "/" + athlete);
  }

  private Response update(
      String token,
      UUID championship,
      UUID athlete,
      String etag,
      String fullName,
      String justification) {
    var request =
        given()
            .auth()
            .oauth2(token)
            .contentType(ContentType.JSON)
            .body(patchBody(fullName, justification));
    if (etag != null) request.header("If-Match", etag);
    return request.patch(athletesPath(championship) + "/" + athlete);
  }

  private Response remove(
      String token, UUID championship, UUID athlete, String etag, String justification) {
    var request =
        given()
            .auth()
            .oauth2(token)
            .contentType(ContentType.JSON)
            .body(Map.of("justification", justification));
    if (etag != null) request.header("If-Match", etag);
    return request.post(athletesPath(championship) + "/" + athlete + "/removal");
  }

  private Response updatePublicAuthorization(
      String token,
      UUID championship,
      UUID athlete,
      String etag,
      boolean authorized,
      Boolean attestsAdultEligibility,
      Boolean attestsAuthorizationObtained,
      String justification) {
    var body = new java.util.LinkedHashMap<String, Object>();
    body.put("authorized", authorized);
    if (attestsAdultEligibility != null)
      body.put("attestsAdultEligibility", attestsAdultEligibility);
    if (attestsAuthorizationObtained != null) {
      body.put("attestsAuthorizationObtained", attestsAuthorizationObtained);
    }
    if (justification != null) body.put("justification", justification);
    var request = given().auth().oauth2(token).contentType(ContentType.JSON).body(body);
    if (etag != null) request.header("If-Match", etag);
    return request.patch(athletesPath(championship) + "/" + athlete + "/public-authorization");
  }

  private String athletesPath(UUID championship) {
    return "/api/v1/championships/" + championship + "/athletes";
  }

  private Map<String, Object> patchBody(String fullName, String justification) {
    var body = new java.util.LinkedHashMap<String, Object>();
    body.put("fullName", fullName);
    if (justification != null) body.put("justification", justification);
    return body;
  }

  private String token(String subject) {
    return Jwt.claims()
        .subject(subject)
        .issuer(ISSUER)
        .audience(Set.of(AUDIENCE))
        .expiresAt(Instant.now().plusSeconds(300))
        .sign();
  }

  private long athleteCount(UUID championship) {
    return count("SELECT count(*) FROM athletes WHERE championship_id=$1", Tuple.of(championship));
  }

  private long auditCount(UUID championship, String action) {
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
      assertTrue(
          expected.getMessage() == null
              || !expected.getMessage().contains("Expected PostgreSQL to reject"));
    }
  }

  private void assertProblem(Response response, int status) {
    response.then().statusCode(status).contentType("application/problem+json");
  }

  private record Organizer(String token, UUID userId) {}
}
