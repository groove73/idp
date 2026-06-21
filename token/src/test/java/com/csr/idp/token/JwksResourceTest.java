package com.csr.idp.token;

import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;

import static io.restassured.RestAssured.given;
import static org.hamcrest.CoreMatchers.notNullValue;

@QuarkusTest
public class JwksResourceTest {

    @Test
    public void testJwksEndpoint() {
        given()
          .when().get("/jwks")
          .then()
             .statusCode(200)
             .body("keys", notNullValue());
    }

    @Test
    public void testWellKnownJwksEndpoint() {
        given()
          .when().get("/.well-known/jwks.json")
          .then()
             .statusCode(200)
             .body("keys", notNullValue());
    }
}
