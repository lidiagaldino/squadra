package br.com.squadra;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;

import io.quarkus.test.common.QuarkusTestResource;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.oidc.server.OidcWiremockTestResource;
import io.restassured.http.ContentType;
import io.smallrye.jwt.build.Jwt;
import java.time.Instant;
import java.util.Set;
import org.junit.jupiter.api.Test;

@QuarkusTest
@QuarkusTestResource(OidcWiremockTestResource.class)
class AuthenticationCheckResourceTest {

  private static final String ISSUER = "https://server.example.com";
  private static final String AUDIENCE = "https://service.example.com";

  @Test
  void rejectsRequestsWithoutBearerToken() {
    given().when().get("/api/v1/auth/check").then().statusCode(401);
  }

  @Test
  void acceptsValidAccessTokenWithoutReturningClaims() {
    given()
        .auth()
        .oauth2(token(ISSUER, AUDIENCE, Instant.now().plusSeconds(60)))
        .when()
        .get("/api/v1/auth/check")
        .then()
        .statusCode(200)
        .contentType(ContentType.JSON)
        .body("authenticated", equalTo(true))
        .body("size()", equalTo(1));
  }

  @Test
  void rejectsTokenFromUnexpectedIssuer() {
    given()
        .auth()
        .oauth2(token("https://untrusted.example.com", AUDIENCE, Instant.now().plusSeconds(60)))
        .when()
        .get("/api/v1/auth/check")
        .then()
        .statusCode(401);
  }

  @Test
  void rejectsTokenForUnexpectedAudience() {
    given()
        .auth()
        .oauth2(token(ISSUER, "https://another-api.example.com", Instant.now().plusSeconds(60)))
        .when()
        .get("/api/v1/auth/check")
        .then()
        .statusCode(401);
  }

  @Test
  void rejectsExpiredToken() {
    given()
        .auth()
        .oauth2(token(ISSUER, AUDIENCE, Instant.now().minusSeconds(60)))
        .when()
        .get("/api/v1/auth/check")
        .then()
        .statusCode(401);
  }

  @Test
  void rejectsTokenWithInvalidSignature() {
    String validToken = token(ISSUER, AUDIENCE, Instant.now().plusSeconds(60));
    int signatureCharacter = validToken.lastIndexOf('.') + 1;
    char replacement = validToken.charAt(signatureCharacter) == 'a' ? 'b' : 'a';
    String tamperedToken = validToken.substring(0, signatureCharacter) + replacement;

    given().auth().oauth2(tamperedToken).when().get("/api/v1/auth/check").then().statusCode(401);
  }

  @Test
  void rejectsTokenWithoutSubject() {
    String tokenWithoutSubject =
        Jwt.claims()
            .issuer(ISSUER)
            .audience(Set.of(AUDIENCE))
            .expiresAt(Instant.now().plusSeconds(60))
            .sign();

    given()
        .auth()
        .oauth2(tokenWithoutSubject)
        .when()
        .get("/api/v1/auth/check")
        .then()
        .statusCode(401);
  }

  private String token(String issuer, String audience, Instant expiresAt) {
    return Jwt.claims()
        .subject("auth0|integration-test-user")
        .preferredUserName("integration-test-user")
        .issuer(issuer)
        .audience(Set.of(audience))
        .expiresAt(expiresAt)
        .sign();
  }
}
