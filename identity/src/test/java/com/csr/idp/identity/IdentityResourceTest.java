package com.csr.idp.identity;

import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import org.junit.jupiter.api.Test;
import java.util.UUID;
import static io.restassured.RestAssured.given;
import static org.hamcrest.CoreMatchers.*;

@QuarkusTest
public class IdentityResourceTest {

    @Test
    public void testUserLifecycleAndRbac() {
        String uniqueEmail = "test-" + UUID.randomUUID() + "@example.com";

        // 1. Create user
        String userIdStr = given()
            .contentType(ContentType.JSON)
            .body("{\"email\":\"" + uniqueEmail + "\",\"password\":\"myPassword123!\"}")
            .when().post("/users")
            .then()
            .statusCode(201)
            .body("email", is(uniqueEmail))
            .body("userId", notNullValue())
            .extract().path("userId");

        // 2. Fetch user by email
        given()
            .when().get("/users/email/" + uniqueEmail)
            .then()
            .statusCode(200)
            .body("userId", is(userIdStr));

        // 3. Create role
        given()
            .contentType(ContentType.JSON)
            .body("{\"name\":\"ADMIN\",\"description\":\"Administrator role\"}")
            .when().post("/rbac/roles")
            .then()
            .statusCode(anyOf(is(201), is(409))); // 201 Created or 409 Conflict if already exists

        // 4. Assign role
        given()
            .contentType(ContentType.JSON)
            .body("{\"roleName\":\"ADMIN\"}")
            .when().post("/rbac/users/" + userIdStr + "/roles")
            .then()
            .statusCode(201)
            .body("roleName", is("ADMIN"));

        // 5. Check permission (RBAC)
        given()
            .when().get("/rbac/users/" + userIdStr + "/check-permission?role=ADMIN")
            .then()
            .statusCode(200)
            .body("allowed", is(true));

        // 6. Set attribute (ABAC)
        given()
            .contentType(ContentType.JSON)
            .body("{\"key\":\"department\",\"value\":\"engineering\"}")
            .when().post("/rbac/users/" + userIdStr + "/attributes")
            .then()
            .statusCode(200)
            .body("attrKey", is("department"))
            .body("attrValue", is("engineering"));

        // 7. Check permission (RBAC + ABAC)
        given()
            .when().get("/rbac/users/" + userIdStr + "/check-permission?role=ADMIN&attrKey=department&attrValue=engineering")
            .then()
            .statusCode(200)
            .body("allowed", is(true));

        // 8. SCIM check
        given()
            .contentType("application/scim+json")
            .when().get("/scim/v2/Users/" + userIdStr)
            .then()
            .statusCode(200)
            .body("id", is(userIdStr))
            .body("userName", is(uniqueEmail));
    }
}
