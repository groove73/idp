package com.csr.idp.auth.resource;

import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import io.vertx.core.json.JsonObject;
import java.util.List;

@Path("/.well-known")
public class OidcDiscoveryResource {

    @GET
    @Path("/openid-configuration")
    @Produces(MediaType.APPLICATION_JSON)
    public String getDiscovery() {
        return new JsonObject()
                .put("issuer", "https://idp.csr.com")
                .put("authorization_endpoint", "https://idp.csr.com/authorize")
                .put("token_endpoint", "https://idp.csr.com/token")
                .put("userinfo_endpoint", "https://idp.csr.com/userinfo")
                .put("jwks_uri", "https://idp.csr.com/jwks")
                .put("response_types_supported", List.of("code"))
                .put("subject_types_supported", List.of("public"))
                .put("id_token_signing_alg_values_supported", List.of("RS256"))
                .put("scopes_supported", List.of("openid", "profile", "email"))
                .put("token_endpoint_auth_methods_supported", List.of("client_secret_post", "client_secret_basic"))
                .put("code_challenge_methods_supported", List.of("S256"))
                .encodePrettily();
    }
}
