package br.com.squadra;

import static io.restassured.RestAssured.given;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import io.quarkus.test.common.QuarkusTestResource;
import io.quarkus.test.junit.QuarkusTest;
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
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

@QuarkusTest
@QuarkusTestResource(OidcWiremockTestResource.class)
class ChampionshipResourceTest {

  private static final String ISSUER = "https://server.example.com";
  private static final String AUDIENCE = "https://service.example.com";
  private static final String NO_OPTIONAL_FIELDS =
      """
      {"name":"  New Cup  "}
      """;

  @Inject PgPool pool;

  @Test
  void publishesChampionshipUpdatePreconditionContractInOpenApi() {
    String openApi =
        given()
            .accept("application/json")
            .get("/q/openapi?format=json")
            .then()
            .statusCode(200)
            .extract()
            .asString();

    assertTrue(openApi.contains("If-Match"));
    assertTrue(openApi.contains("\"412\""));
    assertTrue(openApi.contains("\"428\""));
    assertTrue(openApi.contains("application/problem+json"));
  }

  @BeforeEach
  void clearChampionships() {
    execute("DELETE FROM championships");
  }

  @Test
  void createsDraftPrivateChampionshipWithOnlyAuthenticatedUserAsOwner() {
    String token = token("created-owner", null);
    provision(token);
    String body =
        """
        {
          "name":"  One Day Cup  ",
          "description":"Community competition",
          "startDate":"2026-04-03",
          "endDate":"2026-04-03",
          "location":"Local field",
          "timeZone":"America/Sao_Paulo"
        }
        """;

    Response response = create(token, body);

    response
        .then()
        .statusCode(201)
        .contentType(ContentType.JSON)
        .header("Cache-Control", "no-store")
        .body("name", org.hamcrest.Matchers.equalTo("One Day Cup"))
        .body("startDate", org.hamcrest.Matchers.equalTo("2026-04-03"))
        .body("endDate", org.hamcrest.Matchers.equalTo("2026-04-03"))
        .body("timeZone", org.hamcrest.Matchers.equalTo("America/Sao_Paulo"))
        .body("status", org.hamcrest.Matchers.equalTo("DRAFT"))
        .body("isPublished", org.hamcrest.Matchers.equalTo(false))
        .body("ownerId", org.hamcrest.Matchers.nullValue())
        .body("issuer", org.hamcrest.Matchers.nullValue());
    UUID championshipId = UUID.fromString(response.jsonPath().getString("id"));
    UUID ownerId = userId("created-owner");

    assertEquals(
        1L, count("SELECT count(*) FROM championships WHERE id = $1", Tuple.of(championshipId)));
    assertEquals(
        1L,
        count(
            "SELECT count(*) FROM championship_members WHERE championship_id = $1 AND user_id = $2 AND role = 'OWNER'",
            Tuple.of(championshipId, ownerId)));
    response.then().header("Location", org.hamcrest.Matchers.endsWith(championshipId.toString()));
  }

  @Test
  void createsWithoutOptionalFieldsUsingDefaultTimeZone() {
    String token = token("optional-fields-owner", null);
    provision(token);

    create(token, NO_OPTIONAL_FIELDS)
        .then()
        .statusCode(201)
        .body("name", org.hamcrest.Matchers.equalTo("New Cup"))
        .body("description", org.hamcrest.Matchers.nullValue())
        .body("startDate", org.hamcrest.Matchers.nullValue())
        .body("endDate", org.hamcrest.Matchers.nullValue())
        .body("location", org.hamcrest.Matchers.nullValue())
        .body("timeZone", org.hamcrest.Matchers.equalTo("America/Sao_Paulo"));
  }

  @Test
  void reportsUnauthenticatedAndUnprovisionedIdentityUsingProblemDetails() {
    given()
        .contentType(ContentType.JSON)
        .body(NO_OPTIONAL_FIELDS)
        .when()
        .post("/api/v1/championships")
        .then()
        .statusCode(401);

    create(token("not-yet-provisioned", null), NO_OPTIONAL_FIELDS)
        .then()
        .statusCode(404)
        .contentType("application/problem+json");
  }

  @Test
  void rejectsInvalidFieldsAndAuthorityFieldsWithoutPersisting() {
    String subject = "invalid-create";
    String token = token(subject, null);
    provision(token);

    assertProblem(create(token, "{\"name\":\"  \"}"), 400);
    assertProblem(create(token, "{\"name\":\"x\",\"startDate\":\"2026-01-01\"}"), 400);
    assertProblem(
        create(token, "{\"name\":\"x\",\"startDate\":\"2026-04-02\",\"endDate\":\"2026-04-01\"}"),
        400);
    assertProblem(create(token, "{\"name\":\"x\",\"timeZone\":\"Not/AZone\"}"), 400);
    assertProblem(create(token, "{\"name\":\"x\",\"timeZone\":null}"), 400);
    assertProblem(create(token, "{\"name\":\"x\",\"status\":\"ACTIVE\"}"), 400);
    assertProblem(create(token, "{\"name\":\"x\",\"ownerId\":\"forged\"}"), 400);
    assertProblem(
        given()
            .auth()
            .oauth2(token)
            .contentType(ContentType.JSON)
            .body("{")
            .when()
            .post("/api/v1/championships"),
        400);
    assertEquals(0L, count("SELECT count(*) FROM championships"));
  }

  @Test
  void enforcesFieldMaximumLengths() {
    String token = token("length-limits", null);
    provision(token);
    assertEquals(201, create(token, json("x".repeat(120))).statusCode());
    assertProblem(create(token, json("x".repeat(121))), 400);
    assertProblem(
        create(token, "{\"name\":\"x\",\"description\":\"" + "d".repeat(2_001) + "\"}"), 400);
    assertProblem(create(token, "{\"name\":\"x\",\"location\":\"" + "l".repeat(256) + "\"}"), 400);
  }

  @Test
  void rollsBackChampionshipWhenOwnerMembershipPersistenceFails() {
    String token = token("rollback-owner", null);
    provision(token);
    execute(
        "CREATE OR REPLACE FUNCTION test_reject_championship_owner() RETURNS trigger "
            + "LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced member persistence failure'; END $$");
    execute(
        "CREATE TRIGGER test_reject_championship_owner BEFORE INSERT ON championship_members "
            + "FOR EACH ROW EXECUTE FUNCTION test_reject_championship_owner()");
    try {
      create(token, json("rollback proof"))
          .then()
          .statusCode(500)
          .contentType("application/problem+json");
      assertEquals(
          0L,
          count("SELECT count(*) FROM championships WHERE name = $1", Tuple.of("rollback proof")));
    } finally {
      execute("DROP TRIGGER IF EXISTS test_reject_championship_owner ON championship_members");
      execute("DROP FUNCTION IF EXISTS test_reject_championship_owner()");
    }
  }

  @Test
  void databasePreventsDuplicateMembersMultipleOwnersAndUnpairedDates() {
    String firstToken = token("constraint-owner-one", null);
    String secondToken = token("constraint-owner-two", null);
    provision(firstToken);
    provision(secondToken);
    UUID championshipId =
        UUID.fromString(create(firstToken, json("constraint cup")).jsonPath().getString("id"));
    UUID firstUser = userId("constraint-owner-one");
    UUID secondUser = userId("constraint-owner-two");

    assertPostgresConstraint(
        pool.preparedQuery(
                "INSERT INTO championship_members (championship_id,user_id,role,created_at) VALUES ($1,$2,'OWNER',now())")
            .execute(Tuple.of(championshipId, firstUser)));
    assertPostgresConstraint(
        pool.preparedQuery(
                "INSERT INTO championship_members (championship_id,user_id,role,created_at) VALUES ($1,$2,'OWNER',now())")
            .execute(Tuple.of(championshipId, secondUser)));
    assertPostgresConstraint(
        pool.preparedQuery(
                "INSERT INTO championships (id,name,start_date,created_at,updated_at) VALUES ($1,'date constraint',DATE '2026-01-01',now(),now())")
            .execute(Tuple.of(UUID.randomUUID())));
  }

  @Test
  void rejectsInvalidAndMissingTokens() {
    given()
        .contentType(ContentType.JSON)
        .body(NO_OPTIONAL_FIELDS)
        .when()
        .post("/api/v1/championships")
        .then()
        .statusCode(401)
        .contentType("application/problem+json");
    given()
        .auth()
        .oauth2(token("wrong-issuer", "https://invalid.example"))
        .contentType(ContentType.JSON)
        .body(NO_OPTIONAL_FIELDS)
        .when()
        .post("/api/v1/championships")
        .then()
        .statusCode(401);
  }

  @Test
  void listsOnlyChampionshipsWithinTheAuthenticatedMembershipScope() {
    String firstToken = token("listing-owner-one", null);
    String secondToken = token("listing-owner-two", null);
    provision(firstToken);
    provision(secondToken);
    create(firstToken, json("Organizer one cup"));
    create(secondToken, json("Organizer two cup"));

    Response firstPage = list(firstToken, "");
    Response secondPage = list(secondToken, "");

    firstPage
        .then()
        .statusCode(200)
        .contentType(ContentType.JSON)
        .body("items.size()", org.hamcrest.Matchers.equalTo(1))
        .body("items[0].name", org.hamcrest.Matchers.equalTo("Organizer one cup"))
        .body("items[0].membershipRole", org.hamcrest.Matchers.equalTo("OWNER"))
        .body("items[0].isPublished", org.hamcrest.Matchers.equalTo(false))
        .body("nextCursor", org.hamcrest.Matchers.nullValue());
    secondPage
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(1))
        .body("items[0].name", org.hamcrest.Matchers.equalTo("Organizer two cup"));
  }

  @Test
  void listsChampionshipsForCollaboratorsWithinTheirMembershipScope() {
    String ownerToken = token("collaborator-list-owner", null);
    String collaboratorToken = token("collaborator-list-user", null);
    String unrelatedToken = token("collaborator-list-unrelated", null);
    provision(ownerToken);
    provision(collaboratorToken);
    provision(unrelatedToken);
    UUID championshipId =
        UUID.fromString(
            create(ownerToken, json("Shared read-only championship")).jsonPath().getString("id"));
    addCollaborator(championshipId, userId("collaborator-list-user"), false);

    list(collaboratorToken, "")
        .then()
        .statusCode(200)
        .body("items.size()", org.hamcrest.Matchers.equalTo(1))
        .body("items[0].id", org.hamcrest.Matchers.equalTo(championshipId.toString()))
        .body("items[0].membershipRole", org.hamcrest.Matchers.equalTo("COLLABORATOR"));
    list(unrelatedToken, "").then().statusCode(200).body("items", org.hamcrest.Matchers.empty());
  }

  @Test
  void returnsAnEmptyListAndRejectsUnauthenticatedOrMalformedPagination() {
    given().when().get("/api/v1/championships").then().statusCode(401);

    String token = token("empty-list-owner", null);
    provision(token);
    list(token, "")
        .then()
        .statusCode(200)
        .body("items", org.hamcrest.Matchers.empty())
        .body("nextCursor", org.hamcrest.Matchers.nullValue());
    list(token, "?cursor=malformed").then().statusCode(400).contentType("application/problem+json");
    list(token, "?limit=0").then().statusCode(400).contentType("application/problem+json");
    list(token, "?limit=101").then().statusCode(400).contentType("application/problem+json");
  }

  @Test
  void paginatesAtDefaultAndMaximumLimitsWithoutDuplicatesOrSkippedRows() {
    String token = token("paginated-list-owner", null);
    provision(token);
    UUID ownerId = userId("paginated-list-owner");
    seedChampionships(ownerId, 105);

    Response defaultPage = list(token, "");
    defaultPage.then().statusCode(200).body("items.size()", org.hamcrest.Matchers.equalTo(20));
    assertTrue(defaultPage.jsonPath().getString("nextCursor") != null);

    Response maximumPage = list(token, "?limit=100");
    maximumPage.then().statusCode(200).body("items.size()", org.hamcrest.Matchers.equalTo(100));
    assertTrue(maximumPage.jsonPath().getString("nextCursor") != null);

    List<String> allIds = new ArrayList<>();
    String cursor = null;
    do {
      String query = "?limit=20" + (cursor == null ? "" : "&cursor=" + cursor);
      Response page = list(token, query).then().statusCode(200).extract().response();
      allIds.addAll(page.jsonPath().getList("items.id", String.class));
      cursor = page.jsonPath().getString("nextCursor");
    } while (cursor != null);

    assertEquals(105, allIds.size());
    assertEquals(105, new HashSet<>(allIds).size());
    assertFalse(allIds.isEmpty());
    assertEquals("00000000-0000-0000-0000-000000000105", allIds.get(0));
    assertEquals("00000000-0000-0000-0000-000000000001", allIds.get(104));
  }

  @Test
  void returnsChampionshipDetailsAndVersionOnlyToItsOwner() {
    String ownerToken = token("details-owner", null);
    String otherToken = token("details-other", null);
    provision(ownerToken);
    provision(otherToken);
    UUID championshipId =
        UUID.fromString(
            create(
                    ownerToken,
                    "{\"name\":\"Scoped details\",\"description\":\"Approved details\","
                        + "\"startDate\":\"2026-04-03\",\"endDate\":\"2026-04-03\","
                        + "\"location\":\"City field\",\"timeZone\":\"America/Sao_Paulo\"}")
                .jsonPath()
                .getString("id"));

    Response details = getDetails(ownerToken, championshipId.toString());
    details
        .then()
        .statusCode(200)
        .contentType(ContentType.JSON)
        .header("Cache-Control", "no-store")
        .header("ETag", "\"0\"")
        .body("id", org.hamcrest.Matchers.equalTo(championshipId.toString()))
        .body("name", org.hamcrest.Matchers.equalTo("Scoped details"))
        .body("description", org.hamcrest.Matchers.equalTo("Approved details"))
        .body("startDate", org.hamcrest.Matchers.equalTo("2026-04-03"))
        .body("endDate", org.hamcrest.Matchers.equalTo("2026-04-03"))
        .body("location", org.hamcrest.Matchers.equalTo("City field"))
        .body("timeZone", org.hamcrest.Matchers.equalTo("America/Sao_Paulo"))
        .body("status", org.hamcrest.Matchers.equalTo("DRAFT"))
        .body("isPublished", org.hamcrest.Matchers.equalTo(false))
        .body("membershipRole", org.hamcrest.Matchers.equalTo("OWNER"))
        .body(
            "effectivePermissions",
            org.hamcrest.Matchers.equalTo(
                List.of(
                    "READ_CHAMPIONSHIP",
                    "EDIT_CHAMPIONSHIP",
                    "MANAGE_CATEGORIES",
                    "MANAGE_TEAMS",
                    "MANAGE_ATHLETES")))
        .body("version", org.hamcrest.Matchers.equalTo(0));
    assertEquals(
        1, count("SELECT count(*) FROM championships WHERE id = $1", Tuple.of(championshipId)));

    Response inaccessible = getDetails(otherToken, championshipId.toString());
    assertProblem(inaccessible, 404);
    assertFalse(inaccessible.asString().contains("Scoped details"));
    assertProblem(getDetails(ownerToken, UUID.randomUUID().toString()), 404);
    assertProblem(getDetails(ownerToken, "malformed"), 404);
    given().when().get("/api/v1/championships/" + championshipId).then().statusCode(401);
  }

  @Test
  void returnsNullableDetailsForChampionshipWithoutOptionalValues() {
    String token = token("details-optional-fields", null);
    provision(token);
    UUID championshipId =
        UUID.fromString(create(token, NO_OPTIONAL_FIELDS).jsonPath().getString("id"));

    getDetails(token, championshipId.toString())
        .then()
        .statusCode(200)
        .body("description", org.hamcrest.Matchers.nullValue())
        .body("startDate", org.hamcrest.Matchers.nullValue())
        .body("endDate", org.hamcrest.Matchers.nullValue())
        .body("location", org.hamcrest.Matchers.nullValue())
        .body("membershipRole", org.hamcrest.Matchers.equalTo("OWNER"));
  }

  @Test
  void collaboratorAccessIsReadOnlyByDefaultAndRevocationAffectsTheNextRequest() {
    String ownerToken = token("access-owner", null);
    String collaboratorToken = token("access-collaborator", null);
    provision(ownerToken);
    provision(collaboratorToken);
    UUID championshipId =
        UUID.fromString(
            create(ownerToken, json("Access-controlled championship")).jsonPath().getString("id"));
    UUID collaboratorId = userId("access-collaborator");
    addCollaborator(championshipId, collaboratorId, false);

    getDetails(collaboratorToken, championshipId.toString())
        .then()
        .statusCode(200)
        .body("membershipRole", org.hamcrest.Matchers.equalTo("COLLABORATOR"))
        .body("effectivePermissions", org.hamcrest.Matchers.equalTo(List.of("READ_CHAMPIONSHIP")));
    assertProblem(
        patch(
            collaboratorToken,
            championshipId.toString(),
            "\"999\"",
            "{\"name\":\"Unauthorized stale update\"}"),
        403);

    addChampionshipEditPermission(championshipId, collaboratorId);
    getDetails(collaboratorToken, championshipId.toString())
        .then()
        .statusCode(200)
        .body(
            "effectivePermissions",
            org.hamcrest.Matchers.equalTo(List.of("READ_CHAMPIONSHIP", "EDIT_CHAMPIONSHIP")));
    patch(collaboratorToken, championshipId.toString(), "\"0\"", "{\"name\":\"Collaborator edit\"}")
        .then()
        .statusCode(200)
        .body("name", org.hamcrest.Matchers.equalTo("Collaborator edit"))
        .body("membershipRole", org.hamcrest.Matchers.equalTo("COLLABORATOR"))
        .body(
            "effectivePermissions",
            org.hamcrest.Matchers.equalTo(List.of("READ_CHAMPIONSHIP", "EDIT_CHAMPIONSHIP")))
        .body("version", org.hamcrest.Matchers.equalTo(1));

    removeChampionshipEditPermission(championshipId, collaboratorId);
    assertProblem(
        patch(collaboratorToken, championshipId.toString(), "\"0\"", "{\"name\":\"Revoked edit\"}"),
        403);
    getDetails(collaboratorToken, championshipId.toString())
        .then()
        .statusCode(200)
        .body("effectivePermissions", org.hamcrest.Matchers.equalTo(List.of("READ_CHAMPIONSHIP")));
  }

  @Test
  void checksChampionshipAccessBeforeReturningIfMatchSyntaxErrors() {
    String ownerToken = token("if-match-owner", null);
    String collaboratorToken = token("if-match-collaborator", null);
    String outsiderToken = token("if-match-outsider", null);
    provision(ownerToken);
    provision(collaboratorToken);
    provision(outsiderToken);
    UUID championshipId =
        UUID.fromString(
            create(ownerToken, json("If-Match authorization order")).jsonPath().getString("id"));
    addCollaborator(championshipId, userId("if-match-collaborator"), false);

    assertProblem(
        patch(outsiderToken, championshipId.toString(), null, "{\"name\":\"No access\"}"), 404);
    assertProblem(
        patch(outsiderToken, championshipId.toString(), "\"999\"", "{\"name\":\"No access\"}"),
        404);
    assertProblem(
        patch(outsiderToken, championshipId.toString(), "malformed", "{\"name\":\"No access\"}"),
        404);
    assertProblem(
        patch(collaboratorToken, championshipId.toString(), null, "{\"name\":\"Read only\"}"), 403);
    assertProblem(
        patch(
            collaboratorToken, championshipId.toString(), "malformed", "{\"name\":\"Read only\"}"),
        403);

    assertProblem(
        patch(ownerToken, championshipId.toString(), null, "{\"name\":\"Missing tag\"}"), 428);
    assertProblem(
        patch(ownerToken, championshipId.toString(), "malformed", "{\"name\":\"Malformed tag\"}"),
        400);
  }

  @Test
  void updatesOnlyEditableFieldsAndRequiresTheCurrentVersion() {
    String ownerToken = token("update-owner", null);
    String otherToken = token("update-other", null);
    provision(ownerToken);
    provision(otherToken);
    UUID championshipId =
        UUID.fromString(
            create(
                    ownerToken,
                    "{\"name\":\"Before update\",\"description\":\"Keep me\","
                        + "\"startDate\":\"2026-04-03\",\"endDate\":\"2026-04-03\","
                        + "\"location\":\"Field\"}")
                .jsonPath()
                .getString("id"));

    Response firstUpdate =
        patch(ownerToken, championshipId.toString(), "\"0\"", "{\"name\":\"After update\"}")
            .then()
            .statusCode(200)
            .header("ETag", "\"1\"")
            .body("name", org.hamcrest.Matchers.equalTo("After update"))
            .body("description", org.hamcrest.Matchers.equalTo("Keep me"))
            .body("startDate", org.hamcrest.Matchers.equalTo("2026-04-03"))
            .body("endDate", org.hamcrest.Matchers.equalTo("2026-04-03"))
            .body("location", org.hamcrest.Matchers.equalTo("Field"))
            .body("status", org.hamcrest.Matchers.equalTo("DRAFT"))
            .body("isPublished", org.hamcrest.Matchers.equalTo(false))
            .body("membershipRole", org.hamcrest.Matchers.equalTo("OWNER"))
            .body("version", org.hamcrest.Matchers.equalTo(1))
            .extract()
            .response();

    patch(
            ownerToken,
            championshipId.toString(),
            firstUpdate.getHeader("ETag"),
            "{\"description\":\"Second version\"}")
        .then()
        .statusCode(200)
        .header("ETag", "\"2\"")
        .body("name", org.hamcrest.Matchers.equalTo("After update"))
        .body("description", org.hamcrest.Matchers.equalTo("Second version"))
        .body("version", org.hamcrest.Matchers.equalTo(2));

    patch(
            ownerToken,
            championshipId.toString(),
            firstUpdate.getHeader("ETag"),
            "{\"name\":\"Stale overwrite\"}")
        .then()
        .statusCode(412)
        .contentType("application/problem+json");
    assertProblem(
        patch(otherToken, championshipId.toString(), "\"999\"", "{\"name\":\"Spoofed\"}"), 404);
    getDetails(ownerToken, championshipId.toString())
        .then()
        .statusCode(200)
        .body("name", org.hamcrest.Matchers.equalTo("After update"))
        .body("description", org.hamcrest.Matchers.equalTo("Second version"))
        .body("version", org.hamcrest.Matchers.equalTo(2));
  }

  @Test
  void clearsOptionalFieldsOnlyWhenExplicitlySetToNull() {
    String token = token("clear-patch-fields", null);
    provision(token);
    UUID championshipId =
        UUID.fromString(
            create(
                    token,
                    "{\"name\":\"Clear fields\",\"description\":\"Text\","
                        + "\"startDate\":\"2026-04-03\",\"endDate\":\"2026-04-04\","
                        + "\"location\":\"Field\"}")
                .jsonPath()
                .getString("id"));

    patch(
            token,
            championshipId.toString(),
            "\"0\"",
            "{\"description\":null,\"startDate\":null,\"endDate\":null,\"location\":null}")
        .then()
        .statusCode(200)
        .body("description", org.hamcrest.Matchers.nullValue())
        .body("startDate", org.hamcrest.Matchers.nullValue())
        .body("endDate", org.hamcrest.Matchers.nullValue())
        .body("location", org.hamcrest.Matchers.nullValue())
        .body("version", org.hamcrest.Matchers.equalTo(1));
  }

  @Test
  void rejectsInvalidPatchesAndPreconditionsWithoutChangingStoredData() {
    String token = token("invalid-patch", null);
    provision(token);
    UUID championshipId =
        UUID.fromString(create(token, json("Protected values")).jsonPath().getString("id"));

    assertProblem(
        patch(token, championshipId.toString(), null, "{\"name\":\"Missing ETag\"}"), 428);
    assertProblem(
        patch(token, championshipId.toString(), "W/\"0\"", "{\"name\":\"Weak ETag\"}"), 400);
    assertProblem(
        patch(token, championshipId.toString(), "\"0\", \"1\"", "{\"name\":\"List ETag\"}"), 400);
    assertProblem(patch(token, championshipId.toString(), "\"0\"", "{"), 400);
    assertProblem(patch(token, championshipId.toString(), "\"0\"", "[]"), 400);
    assertProblem(patch(token, championshipId.toString(), "\"0\"", "{\"status\":\"ACTIVE\"}"), 400);
    assertProblem(
        patch(token, championshipId.toString(), "\"0\"", "{\"ownerId\":\"forged\"}"), 400);
    assertProblem(patch(token, championshipId.toString(), "\"0\"", "{\"name\":null}"), 400);
    assertProblem(patch(token, championshipId.toString(), "\"0\"", "{\"timeZone\":null}"), 400);
    assertProblem(patch(token, championshipId.toString(), "\"0\"", "{\"description\":42}"), 400);
    assertProblem(
        patch(token, championshipId.toString(), "\"0\"", "{\"startDate\":\"2026-04-03\"}"), 400);
    assertProblem(
        patch(token, championshipId.toString(), "\"0\"", "{\"name\":\"" + "x".repeat(121) + "\"}"),
        400);
    assertProblem(patch(token, "malformed", "\"0\"", "{\"name\":\"x\"}"), 404);
    given()
        .contentType("application/merge-patch+json")
        .body("{\"name\":\"Unauthenticated\"}")
        .when()
        .patch("/api/v1/championships/" + championshipId)
        .then()
        .statusCode(401);

    getDetails(token, championshipId.toString())
        .then()
        .statusCode(200)
        .body("name", org.hamcrest.Matchers.equalTo("Protected values"))
        .body("version", org.hamcrest.Matchers.equalTo(0));
  }

  @Test
  void concurrentUpdatesWithTheSameVersionHaveOneWinner() throws Exception {
    String token = token("concurrent-patch", null);
    provision(token);
    UUID championshipId =
        UUID.fromString(create(token, json("Concurrent cup")).jsonPath().getString("id"));

    var first =
        CompletableFuture.supplyAsync(() ->
            patch(token, championshipId.toString(), "\"0\"", "{\"name\":\"First\"}").statusCode());
    var second =
        CompletableFuture.supplyAsync(() ->
            patch(token, championshipId.toString(), "\"0\"", "{\"name\":\"Second\"}").statusCode());
    List<Integer> statuses = List.of(first.get(), second.get());

    assertEquals(1, statuses.stream().filter(status -> status == 200).count());
    assertEquals(1, statuses.stream().filter(status -> status == 412).count());
    getDetails(token, championshipId.toString())
        .then()
        .statusCode(200)
        .body("version", org.hamcrest.Matchers.equalTo(1));
  }

  @Test
  void rollsBackMetadataWhenDatabaseRejectsTheUpdate() {
    String token = token("rollback-update", null);
    provision(token);
    UUID championshipId =
        UUID.fromString(create(token, json("Rollback update")).jsonPath().getString("id"));
    execute(
        "CREATE OR REPLACE FUNCTION test_reject_championship_update() RETURNS trigger "
            + "LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced championship update failure'; END $$");
    execute(
        "CREATE TRIGGER test_reject_championship_update BEFORE UPDATE ON championships "
            + "FOR EACH ROW EXECUTE FUNCTION test_reject_championship_update()");
    try {
      patch(token, championshipId.toString(), "\"0\"", "{\"name\":\"Must roll back\"}")
          .then()
          .statusCode(500)
          .contentType("application/problem+json");
      getDetails(token, championshipId.toString())
          .then()
          .statusCode(200)
          .body("name", org.hamcrest.Matchers.equalTo("Rollback update"))
          .body("version", org.hamcrest.Matchers.equalTo(0));
    } finally {
      execute("DROP TRIGGER IF EXISTS test_reject_championship_update ON championships");
      execute("DROP FUNCTION IF EXISTS test_reject_championship_update()");
    }
  }

  private void assertProblem(Response response, int status) {
    response.then().statusCode(status).contentType("application/problem+json");
  }

  private Response create(String token, String body) {
    return given()
        .auth()
        .oauth2(token)
        .contentType(ContentType.JSON)
        .body(body)
        .when()
        .post("/api/v1/championships");
  }

  private Response list(String token, String query) {
    return given()
        .auth()
        .oauth2(token)
        .accept(ContentType.JSON)
        .when()
        .get("/api/v1/championships" + query);
  }

  private Response getDetails(String token, String id) {
    return given()
        .auth()
        .oauth2(token)
        .accept(ContentType.JSON)
        .when()
        .get("/api/v1/championships/" + id);
  }

  private Response patch(String token, String id, String ifMatch, String body) {
    var request =
        given().auth().oauth2(token).contentType("application/merge-patch+json").body(body);
    if (ifMatch != null) request.header("If-Match", ifMatch);
    return request.when().patch("/api/v1/championships/" + id);
  }

  private void seedChampionships(UUID ownerId, int count) {
    pool.preparedQuery(
            "INSERT INTO championships (id,name,created_at,updated_at) "
                + "SELECT ('00000000-0000-0000-0000-' || lpad(sequence::text,12,'0'))::uuid, "
                + "'listing-seed-' || sequence, TIMESTAMPTZ '2026-01-01T00:00:00Z', "
                + "TIMESTAMPTZ '2026-01-01T00:00:00Z' FROM generate_series(1,$1) sequence")
        .execute(Tuple.of(count))
        .await()
        .atMost(Duration.ofSeconds(5));
    pool.preparedQuery(
            "INSERT INTO championship_members (championship_id,user_id,role,created_at) "
                + "SELECT id,$1,'OWNER',TIMESTAMPTZ '2026-01-01T00:00:00Z' "
                + "FROM championships WHERE name LIKE 'listing-seed-%'")
        .execute(Tuple.of(ownerId))
        .await()
        .atMost(Duration.ofSeconds(5));
  }

  private void addCollaborator(UUID championshipId, UUID collaboratorId, boolean canEdit) {
    pool.preparedQuery(
            "INSERT INTO championship_members (championship_id,user_id,role,created_at) "
                + "VALUES ($1,$2,'COLLABORATOR',now())")
        .execute(Tuple.of(championshipId, collaboratorId))
        .await()
        .atMost(Duration.ofSeconds(5));
    if (canEdit) addChampionshipEditPermission(championshipId, collaboratorId);
  }

  private void addChampionshipEditPermission(UUID championshipId, UUID collaboratorId) {
    pool.preparedQuery(
            "INSERT INTO championship_member_permissions (championship_id,user_id,permission_code) "
                + "VALUES ($1,$2,'EDIT_CHAMPIONSHIP')")
        .execute(Tuple.of(championshipId, collaboratorId))
        .await()
        .atMost(Duration.ofSeconds(5));
  }

  private void removeChampionshipEditPermission(UUID championshipId, UUID collaboratorId) {
    pool.preparedQuery(
            "DELETE FROM championship_member_permissions WHERE championship_id = $1 AND user_id = $2")
        .execute(Tuple.of(championshipId, collaboratorId))
        .await()
        .atMost(Duration.ofSeconds(5));
  }

  private void provision(String token) {
    given().auth().oauth2(token).when().post("/api/v1/me/provision").then().statusCode(201);
  }

  private UUID userId(String subject) {
    var rows =
        pool.preparedQuery("SELECT id FROM users WHERE issuer = $1 AND subject = $2")
            .execute(Tuple.of(ISSUER, subject))
            .await()
            .atMost(Duration.ofSeconds(5));
    return rows.iterator().next().getUUID("id");
  }

  private long count(String sql) {
    return count(sql, Tuple.tuple());
  }

  private long count(String sql, Tuple parameters) {
    var rows = pool.preparedQuery(sql).execute(parameters).await().atMost(Duration.ofSeconds(5));
    return rows.iterator().next().getLong(0);
  }

  private void execute(String sql) {
    pool.query(sql).execute().await().atMost(Duration.ofSeconds(5));
  }

  private String json(String name) {
    return "{\"name\":\"" + name + "\"}";
  }

  private String token(String subject, String issuer) {
    return Jwt.claims()
        .subject(subject)
        .issuer(issuer == null ? ISSUER : issuer)
        .audience(Set.of(AUDIENCE))
        .expiresAt(Instant.now().plusSeconds(60))
        .sign();
  }

  private void assertPostgresConstraint(io.smallrye.mutiny.Uni<?> operation) {
    Throwable failure =
        assertThrows(RuntimeException.class, () -> operation.await().atMost(Duration.ofSeconds(5)));
    Throwable cause = failure;
    while (cause != null && !(cause instanceof PgException)) {
      cause = cause.getCause();
    }
    assertTrue(cause instanceof PgException, failure.getClass().getName());
  }
}
