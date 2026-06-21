package com.csr.idp.auth.resource;

import com.csr.idp.auth.client.TokenServiceClient;
import com.csr.idp.auth.model.OAuthClient;
import com.csr.idp.auth.service.AuthCodeStore;
import com.csr.idp.protobuf.v1.TokenIssuanceResponse;
import io.vertx.core.json.JsonObject;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;

@Path("/token")
public class TokenResource {

    @Inject
    AuthCodeStore authCodeStore;

    @Inject
    TokenServiceClient tokenServiceClient;

    @POST
    @Consumes(MediaType.APPLICATION_FORM_URLENCODED)
    @Produces(MediaType.APPLICATION_JSON)
    @Transactional
    public Response token(
            @FormParam("grant_type") String grantType,
            @FormParam("client_id") String clientId,
            @FormParam("code") String code,
            @FormParam("redirect_uri") String redirectUri,
            @FormParam("code_verifier") String codeVerifier,
            @FormParam("client_secret") String clientSecret,
            @FormParam("scope") String scope) {

        if ("authorization_code".equals(grantType)) {
            // Retrieve and consume code
            JsonObject codeData = authCodeStore.consumeCode(code);
            if (codeData == null) {
                return errorResponse("invalid_grant", "Authorization code has expired or is invalid");
            }

            String storedClientId = codeData.getString("clientId");
            String storedRedirectUri = codeData.getString("redirectUri");
            String storedCodeChallenge = codeData.getString("codeChallenge");
            String userId = codeData.getString("userId");

            // Verify clientId and redirectUri
            if (!storedClientId.equals(clientId) || !storedRedirectUri.equals(redirectUri)) {
                return errorResponse("invalid_grant", "Client details do not match authorization code");
            }

            // Verify PKCE verifier (mandatory in OAuth 2.1)
            if (codeVerifier == null || !verifyPkce(codeVerifier, storedCodeChallenge)) {
                return errorResponse("invalid_grant", "PKCE code verifier verification failed");
            }

            // Issue tokens via Token service
            List<String> scopes = scope != null ? Arrays.asList(scope.split(" ")) : List.of("openid", "profile");
            TokenIssuanceResponse issuanceResponse = tokenServiceClient.issueTokens(userId, clientId, scopes);

            return Response.ok(new JsonObject()
                    .put("access_token", issuanceResponse.getAccessToken())
                    .put("refresh_token", issuanceResponse.getRefreshToken())
                    .put("expires_in", issuanceResponse.getExpiresIn())
                    .put("token_type", "Bearer")
                    .encode()).build();

        } else if ("client_credentials".equals(grantType)) {
            OAuthClient client = OAuthClient.findById(clientId);
            if (client == null || !client.clientSecretHash.equals(clientSecret)) {
                return errorResponse("invalid_client", "Client authentication failed");
            }

            List<String> scopes = scope != null ? Arrays.asList(scope.split(" ")) : List.of("client");
            TokenIssuanceResponse issuanceResponse = tokenServiceClient.issueTokens("system", clientId, scopes);

            return Response.ok(new JsonObject()
                    .put("access_token", issuanceResponse.getAccessToken())
                    .put("expires_in", issuanceResponse.getExpiresIn())
                    .put("token_type", "Bearer")
                    .encode()).build();
        }

        return errorResponse("unsupported_grant_type", "Supported grant types are authorization_code and client_credentials");
    }

    private Response errorResponse(String error, String description) {
        return Response.status(Response.Status.BAD_REQUEST)
                .entity(new JsonObject()
                        .put("error", error)
                        .put("error_description", description)
                        .encode())
                .build();
    }

    private boolean verifyPkce(String codeVerifier, String codeChallenge) {
        if (codeChallenge == null || codeVerifier == null) {
            return false;
        }
        try {
            byte[] bytes = codeVerifier.getBytes(StandardCharsets.US_ASCII);
            MessageDigest messageDigest = MessageDigest.getInstance("SHA-256");
            byte[] digest = messageDigest.digest(bytes);
            String computedChallenge = Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
            return computedChallenge.equals(codeChallenge);
        } catch (Exception e) {
            return false;
        }
    }
}
