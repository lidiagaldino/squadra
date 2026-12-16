package br.com.squadra;

import static io.restassured.RestAssured.given;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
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
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.Test;

@QuarkusTest
@QuarkusTestResource(OidcWiremockTestResource.class)
class CurrentUserResourceTest {

  private static final String ISSUER = "https://server.example.com";
  private static final String AUDIENCE = "https://service.example.com";

  @Inject PgPool pool;

  @Test
  void provisionsAndRetrievesCurrentIdentityWithoutExposingExternalKeys() {
    String accessToken = token("provisioned-user", "organizer@example.test", "Organizer");

    Response created = provision(accessToken);
    created
        .then()
        .statusCode(201)
        .contentType(ContentType.JSON)
        .header("Cache-Control", "no-store")
        .body("email", org.hamcrest.Matchers.equalTo("organizer@example.test"))
        .body("displayName", org.hamcrest.Matchers.equalTo("Organizer"))
        .body("issuer", org.hamcrest.Matchers.nullValue())
        .body("subject", org.hamcrest.Matchers.nullValue());
    UUID userId = UUID.fromString(created.jsonPath().getString("id"));

    Response repeated = provision(accessToken);
    repeated.then().statusCode(200).body("id", org.hamcrest.Matchers.equalTo(userId.toString()));

    given()
        .auth()
        .oauth2(accessToken)
        .when()
        .get("/api/v1/me")
        .then()
        .statusCode(200)
        .header("Cache-Control", "no-store")
        .body("id", org.hamcrest.Matchers.equalTo(userId.toString()));
  }

  @Test
  void provisionsWhenOptionalClaimsAreMissingOrNotStrings() {
    Response created = provision(tokenWithOptionalClaims("claims-absent", null, null));
    created
        .then()
        .statusCode(201)
        .body("email", org.hamcrest.Matchers.nullValue())
        .body("displayName", org.hamcrest.Matchers.nullValue());

    String nonStringEmail =
        Jwt.claims()
            .subject("claims-not-string")
            .issuer(ISSUER)
            .audience(Set.of(AUDIENCE))
            .expiresAt(Instant.now().plusSeconds(60))
            .claim("email", 17)
            .claim("name", true)
            .sign();

    provision(nonStringEmail)
        .then()
        .statusCode(201)
        .body("email", org.hamcrest.Matchers.nullValue())
        .body("displayName", org.hamcrest.Matchers.nullValue());
  }

  @Test
  void doesNotMergeDifferentIdentitiesWithTheSameEmail() {
    String sharedEmail = "shared@example.test";
    Response first = provision(token("same-email-user-one", sharedEmail, "First"));
    Response second = provision(token("same-email-user-two", sharedEmail, "Second"));

    first.then().statusCode(201);
    second.then().statusCode(201);
    assertNotEquals(first.jsonPath().getString("id"), second.jsonPath().getString("id"));
  }

  @Test
  void concurrentProvisioningReturnsOneStableIdentity() {
    String accessToken = token("concurrent-user", "parallel@example.test", "Parallel");
    CompletableFuture<Response> first = CompletableFuture.supplyAsync(() -> provision(accessToken));
    CompletableFuture<Response> second =
        CompletableFuture.supplyAsync(() -> provision(accessToken));

    Response firstResponse = first.join();
    Response secondResponse = second.join();

    assertTrue(Set.of(200, 201).contains(firstResponse.statusCode()));
    assertTrue(Set.of(200, 201).contains(secondResponse.statusCode()));
    assertEquals(
        firstResponse.jsonPath().getString("id"), secondResponse.jsonPath().getString("id"));
    assertEquals(1L, countUsers("concurrent-user"));
  }

  @Test
  void getDoesNotProvisionAnIdentityAsASideEffect() {
    String subject = "get-missing-user";
    String accessToken = token(subject, null, null);

    given().auth().oauth2(accessToken).when().get("/api/v1/me").then().statusCode(404);

    assertEquals(0L, countUsers(subject));
  }

  @Test
  void ignoresIdentityAttributesSuppliedByTheBrowser() {
    String actualToken = token("token-subject", "token@example.test", "Token Name");
    String forgedBody =
        """
        {"issuer":"https://attacker.example","subject":"victim","email":"victim@example.test","userId":"%s"}
        """
            .formatted(UUID.randomUUID());

    Response created =
        given()
            .auth()
            .oauth2(actualToken)
            .contentType(ContentType.JSON)
            .body(forgedBody)
            .when()
            .post("/api/v1/me/provision");

    created
        .then()
        .statusCode(201)
        .body("email", org.hamcrest.Matchers.equalTo("token@example.test"))
        .body("displayName", org.hamcrest.Matchers.equalTo("Token Name"));
    assertEquals(1L, countUsers("token-subject"));
    assertEquals(0L, countUsers("victim"));
  }

  @Test
  void rejectsMissingAndInvalidTokensForIdentityOperations() {
    given().when().post("/api/v1/me/provision").then().statusCode(401);
    given().when().get("/api/v1/me").then().statusCode(401);
    given()
        .auth()
        .oauth2(tokenWithIssuer("https://untrusted.example", "invalid-issuer-user"))
        .when()
        .post("/api/v1/me/provision")
        .then()
        .statusCode(401);
    given()
        .auth()
        .oauth2(tokenWithExpiration("expired-user", Instant.now().minusSeconds(60)))
        .when()
        .get("/api/v1/me")
        .then()
        .statusCode(401);

    assertEquals(0L, countUsers("invalid-issuer-user"));
    assertEquals(0L, countUsers("expired-user"));
  }

  @Test
  void databaseRejectsDuplicateIssuerAndSubject() {
    String subject = "database-unique-user";
    assertEquals(201, provision(token(subject, null, null)).statusCode());

    Throwable failure =
        org.junit.jupiter.api.Assertions.assertThrows(
            RuntimeException.class,
            () -> insertDuplicate(subject).await().atMost(Duration.ofSeconds(5)));

    assertTrue(hasIdentityUniqueConstraintViolation(failure), failureSummary(failure));
  }

  private Response provision(String accessToken) {
    return given().auth().oauth2(accessToken).when().post("/api/v1/me/provision");
  }

  private long countUsers(String subject) {
    var result =
        pool.preparedQuery("SELECT count(*) AS total FROM users WHERE issuer = $1 AND subject = $2")
            .execute(Tuple.of(ISSUER, subject))
            .await()
            .atMost(Duration.ofSeconds(5));
    return result.iterator().next().getLong("total");
  }

  private io.smallrye.mutiny.Uni<io.vertx.mutiny.sqlclient.RowSet<io.vertx.mutiny.sqlclient.Row>>
      insertDuplicate(String subject) {
    return pool.preparedQuery(
            "INSERT INTO users (id, issuer, subject, email, display_name, created_at) "
                + "VALUES ($1, $2, $3, NULL, NULL, $4)")
        .execute(Tuple.of(UUID.randomUUID(), ISSUER, subject, OffsetDateTime.now(ZoneOffset.UTC)));
  }

  private static boolean hasIdentityUniqueConstraintViolation(Throwable failure) {
    Throwable cause = failure;
    while (cause != null) {
      if (cause instanceof ConstraintViolationException violation) {
        return "uq_users_issuer_subject".equals(violation.getConstraintName());
      }
      if (cause instanceof PgException postgresFailure) {
        return "23505".equals(postgresFailure.getCode())
            && "uq_users_issuer_subject".equals(postgresFailure.getConstraint());
      }
      if (cause.getMessage() != null
          && cause.getMessage().contains("23505")
          && cause.getMessage().contains("uq_users_issuer_subject")) {
        return true;
      }
      cause = cause.getCause();
    }
    return false;
  }

  private static String failureSummary(Throwable failure) {
    StringBuilder summary = new StringBuilder();
    Throwable cause = failure;
    while (cause != null) {
      summary
          .append(cause.getClass().getName())
          .append(':')
          .append(cause.getMessage())
          .append(" | ");
      cause = cause.getCause();
    }
    return summary.toString();
  }

  private static String token(String subject, String email, String name) {
    return tokenWithOptionalClaims(subject, email, name);
  }

  private static String tokenWithOptionalClaims(String subject, String email, String name) {
    var claims =
        Jwt.claims()
            .subject(subject)
            .issuer(ISSUER)
            .audience(Set.of(AUDIENCE))
            .expiresAt(Instant.now().plusSeconds(60));
    if (email != null) {
      claims.claim("email", email);
    }
    if (name != null) {
      claims.claim("name", name);
    }
    return claims.sign();
  }

  private static String tokenWithIssuer(String issuer, String subject) {
    return Jwt.claims()
        .subject(subject)
        .issuer(issuer)
        .audience(Set.of(AUDIENCE))
        .expiresAt(Instant.now().plusSeconds(60))
        .sign();
  }

  private static String tokenWithExpiration(String subject, Instant expiration) {
    return Jwt.claims()
        .subject(subject)
        .issuer(ISSUER)
        .audience(Set.of(AUDIENCE))
        .expiresAt(expiration)
        .sign();
  }
}
