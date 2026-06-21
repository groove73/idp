package com.csr.idp.auth.resource;

import com.csr.idp.auth.model.User;
import io.vertx.core.json.JsonObject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.UUID;

@Path("/userinfo")
public class UserInfoResource {

    @GET
    @Produces(MediaType.APPLICATION_JSON)
    @Transactional
    public Response userInfo(@HeaderParam("Authorization") String authHeader) {
        String userIdStr = extractSubjectFromToken(authHeader);
        if (userIdStr == null) {
            return Response.status(Response.Status.UNAUTHORIZED)
                    .entity(new JsonObject().put("error", "invalid_token").put("error_description", "Missing or invalid token").encode())
                    .build();
        }

        try {
            UUID userId = UUID.fromString(userIdStr);
            User user = User.findById(userId);
            if (user == null) {
                return Response.status(Response.Status.NOT_FOUND)
                        .entity(new JsonObject().put("error", "user_not_found").encode())
                        .build();
            }

            return Response.ok(new JsonObject()
                    .put("sub", user.userId.toString())
                    .put("email", user.email)
                    .put("email_verified", true)
                    .put("status", user.status)
                    .encode()).build();

        } catch (IllegalArgumentException e) {
            return Response.status(Response.Status.BAD_REQUEST)
                    .entity(new JsonObject().put("error", "invalid_subject").encode())
                    .build();
        }
    }

    private String extractSubjectFromToken(String authHeader) {
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return null;
        }
        String token = authHeader.substring(7);
        try {
            String[] parts = token.split("\\.");
            if (parts.length >= 2) {
                String payloadJson = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8);
                JsonObject payload = new JsonObject(payloadJson);
                return payload.getString("sub");
            }
        } catch (Exception e) {
            // ignore
        }
        return null;
    }
}
