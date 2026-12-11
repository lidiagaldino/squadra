package br.com.squadra;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;

import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import org.junit.jupiter.api.Test;

@QuarkusTest
class BootstrapResourceTest {

  @Test
  void returnsTechnicalStatus() {
    given()
        .when()
        .get("/api/v1/bootstrap")
        .then()
        .statusCode(200)
        .contentType(ContentType.JSON)
        .body("service", equalTo("squadra-api"))
        .body("status", equalTo("UP"));
  }

  @Test
  void exposesHealthReadiness() {
    given()
        .when()
        .get("/q/health/ready")
        .then()
        .statusCode(200)
        .body("status", equalTo("UP"))
        .body("checks.name", hasItem("reactive-postgresql"))
        .body("checks.name", not(hasItem("Database connections health check")));
  }

  @Test
  void exposesHealthLiveness() {
    given().when().get("/q/health/live").then().statusCode(200).body("status", equalTo("UP"));
  }
}
