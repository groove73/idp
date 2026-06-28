package com.csr.idp.auth.resource;

import com.csr.idp.auth.client.TokenServiceClient;
import com.csr.idp.auth.model.OAuthClient;
import com.csr.idp.auth.service.AuthCodeStore;
import com.csr.idp.protobuf.v1.TokenIssuanceResponse;
import com.nimbusds.jose.JWSObject;
import com.nimbusds.jose.jwk.JWK;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.nimbusds.jose.crypto.RSASSAVerifier;
import com.nimbusds.jose.jwk.RSAKey;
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
import java.util.Date;
import java.util.List;

import io.smallrye.common.annotation.Blocking;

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
    @Blocking
    public Response token(
            @HeaderParam("Authorization") String authorizationHeader,
            @FormParam("grant_type") String grantType,
            @FormParam("client_id") String formClientId,
            @FormParam("code") String code,
            @FormParam("redirect_uri") String redirectUri,
            @FormParam("code_verifier") String codeVerifier,
            @FormParam("client_secret") String formClientSecret,
            @FormParam("client_assertion_type") String clientAssertionType,
            @FormParam("client_assertion") String clientAssertion,
            @FormParam("scope") String scope,
            @FormParam("refresh_token") String refreshToken) {

        String clientId = formClientId;
        String clientSecret = formClientSecret;

        // 1. Basic Auth parsing
        if (authorizationHeader != null && authorizationHeader.toLowerCase().startsWith("basic ")) {
            try {
                String base64Credentials = authorizationHeader.substring("Basic".length()).trim();
                byte[] credDecoded = Base64.getDecoder().decode(base64Credentials);
                String credentials = new String(credDecoded, StandardCharsets.UTF_8);
                // credentials = username:password (in this context client_id:client_secret)
                final String[] values = credentials.split(":", 2);
                if (values.length == 2) {
                    clientId = values[0];
                    clientSecret = values[1];
                }
            } catch (Exception e) {
                return errorResponse("invalid_client", "Invalid Basic Authentication header");
            }
        }

        // 2. JWT Assertion parsing (if present)
        if ("urn:ietf:params:oauth:client-assertion-type:jwt-bearer".equals(clientAssertionType) && clientAssertion != null) {
            try {
                SignedJWT signedJWT = SignedJWT.parse(clientAssertion);
                JWTClaimsSet claims = signedJWT.getJWTClaimsSet();
                
                String sub = claims.getSubject();
                if (sub == null) {
                    return errorResponse("invalid_client", "JWT must contain a sub claim identifying the client");
                }
                
                if (clientId == null) {
                    clientId = sub;
                } else if (!clientId.equals(sub)) {
                    return errorResponse("invalid_client", "client_id mismatch with JWT sub claim");
                }
            } catch (Exception e) {
                return errorResponse("invalid_client", "Failed to parse client_assertion JWT");
            }
        }

        if (clientId == null) {
            return errorResponse("invalid_client", "Client ID is required");
        }

        OAuthClient client = OAuthClient.findById(clientId);
        if (client == null) {
            return errorResponse("invalid_client", "Client not found");
        }

        // 3. Authenticate the client based on tokenAuthMethod
        JsonObject tokenSettings = client.tokenSettings != null ? new JsonObject(client.tokenSettings) : new JsonObject();
        String tokenAuthMethod = tokenSettings.getString("tokenAuthMethod");
        if (tokenAuthMethod == null) {
            tokenAuthMethod = client.clientSecretHash != null && !client.clientSecretHash.isEmpty() ? "CLIENT_SECRET_BASIC" : "NONE";
        }

        if ("PRIVATE_KEY_JWT".equals(tokenAuthMethod)) {
            if (!"urn:ietf:params:oauth:client-assertion-type:jwt-bearer".equals(clientAssertionType) || clientAssertion == null) {
                return errorResponse("invalid_client", "PRIVATE_KEY_JWT authentication requires client_assertion");
            }
            if (!verifyClientAssertion(clientAssertion, client)) {
                return errorResponse("invalid_client", "Failed to verify client_assertion signature or claims");
            }
        } else if ("CLIENT_SECRET_BASIC".equals(tokenAuthMethod)) {
            if (clientSecret == null || !clientSecret.equals(client.clientSecretHash)) {
                return errorResponse("invalid_client", "Invalid client secret");
            }
        } else if ("NONE".equals(tokenAuthMethod)) {
            // Public client, no authentication needed here, but PKCE must be verified later
        } else {
            return errorResponse("invalid_client", "Unsupported client authentication method");
        }

        // 3.5 Verify client is allowed to use this grant type
        if (tokenSettings.containsKey("grantTypes")) {
            io.vertx.core.json.JsonArray arr = tokenSettings.getJsonArray("grantTypes");
            boolean isGrantAllowed = false;
            for (int i = 0; i < arr.size(); i++) {
                if (grantType.equals(arr.getString(i))) {
                    isGrantAllowed = true;
                    break;
                }
            }
            if (!isGrantAllowed) {
                return errorResponse("unauthorized_client", "Client is not authorized to use grant_type: " + grantType);
            }
        }

        // 4. Process Grant Type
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

            // Extract audiences from settings
            List<String> audiences = new java.util.ArrayList<>();
            if (tokenSettings.containsKey("audiences")) {
                io.vertx.core.json.JsonArray audArr = tokenSettings.getJsonArray("audiences");
                for (int i = 0; i < audArr.size(); i++) {
                    audiences.add(audArr.getString(i));
                }
            }

            // Issue tokens via Token service
            List<String> scopes = scope != null ? Arrays.asList(scope.split(" ")) : List.of("openid", "profile");
            TokenIssuanceResponse issuanceResponse = tokenServiceClient.issueTokens(userId, clientId, scopes, audiences);

            boolean supportsRefreshToken = false;
            if (tokenSettings.containsKey("grantTypes")) {
                io.vertx.core.json.JsonArray arr = tokenSettings.getJsonArray("grantTypes");
                for (int i = 0; i < arr.size(); i++) {
                    if ("refresh_token".equals(arr.getString(i))) {
                        supportsRefreshToken = true;
                        break;
                    }
                }
            }

            JsonObject responseJson = new JsonObject()
                    .put("access_token", issuanceResponse.getAccessToken())
                    .put("expires_in", issuanceResponse.getExpiresIn())
                    .put("token_type", "Bearer");

            if (supportsRefreshToken) {
                responseJson.put("refresh_token", issuanceResponse.getRefreshToken());
            }

            return Response.ok(responseJson.encode()).build();

        } else if ("client_credentials".equals(grantType)) {
            // client_credentials grant requires authentication, NONE (public) clients shouldn't use this,
            // but we'll enforce based on their grantTypes config (not implemented here yet, assuming auth is enough)
            if ("NONE".equals(tokenAuthMethod)) {
                return errorResponse("unauthorized_client", "Public clients cannot use client_credentials grant");
            }

            // Extract audiences from settings
            List<String> audiences = new java.util.ArrayList<>();
            if (tokenSettings.containsKey("audiences")) {
                io.vertx.core.json.JsonArray audArr = tokenSettings.getJsonArray("audiences");
                for (int i = 0; i < audArr.size(); i++) {
                    audiences.add(audArr.getString(i));
                }
            }

            List<String> scopes = scope != null ? Arrays.asList(scope.split(" ")) : List.of("client");
            TokenIssuanceResponse issuanceResponse = tokenServiceClient.issueTokens("system", clientId, scopes, audiences);

            return Response.ok(new JsonObject()
                    .put("access_token", issuanceResponse.getAccessToken())
                    .put("expires_in", issuanceResponse.getExpiresIn())
                    .put("token_type", "Bearer")
                    .encode()).build();
        } else if ("refresh_token".equals(grantType)) {
            if (refreshToken == null || refreshToken.isEmpty()) {
                return errorResponse("invalid_request", "Missing refresh_token");
            }
            try {
                SignedJWT signedJWT = SignedJWT.parse(refreshToken);
                JWTClaimsSet claims = signedJWT.getJWTClaimsSet();
                
                String tokenUserId = claims.getSubject();
                String tokenClientId = claims.getStringClaim("client_id");
                String tokenScopesStr = claims.getStringClaim("scope");
                List<String> tokenAud = claims.getAudience();
                
                if (tokenUserId == null) {
                    return errorResponse("invalid_grant", "Invalid refresh token subject");
                }
                
                if (clientId != null && !clientId.equals(tokenClientId)) {
                    return errorResponse("invalid_grant", "client_id mismatch");
                }
                
                if (tokenClientId == null) {
                    tokenClientId = clientId;
                }

                List<String> scopesList = tokenScopesStr != null ? Arrays.asList(tokenScopesStr.split(" ")) : List.of("openid", "profile");
                TokenIssuanceResponse issuanceResponse = tokenServiceClient.issueTokens(tokenUserId, tokenClientId, scopesList, tokenAud);

                return Response.ok(new JsonObject()
                        .put("access_token", issuanceResponse.getAccessToken())
                        .put("refresh_token", issuanceResponse.getRefreshToken())
                        .put("expires_in", issuanceResponse.getExpiresIn())
                        .put("token_type", "Bearer")
                        .encode()).build();
            } catch (Exception e) {
                return errorResponse("invalid_grant", "Failed to parse refresh token: " + e.getMessage());
            }
        }

        return errorResponse("unsupported_grant_type", "Supported grant types are authorization_code, client_credentials, and refresh_token");
    }

    private boolean verifyClientAssertion(String assertion, OAuthClient client) {
        try {
            SignedJWT signedJWT = SignedJWT.parse(assertion);
            JWTClaimsSet claims = signedJWT.getJWTClaimsSet();

            // Verify claims
            if (claims.getExpirationTime() == null || new Date().after(claims.getExpirationTime())) {
                return false; // Expired
            }
            if (claims.getIssuer() == null || !claims.getIssuer().equals(client.clientId)) {
                return false; // Issuer must be client ID
            }
            if (claims.getSubject() == null || !claims.getSubject().equals(client.clientId)) {
                return false; // Subject must be client ID
            }
            // In a real system, verify audience (aud) matches the token endpoint URL.

            // Get client's JWKS
            JsonObject settings = client.tokenSettings != null ? new JsonObject(client.tokenSettings) : new JsonObject();
            JsonObject jwksJson = settings.getJsonObject("jwks");
            if (jwksJson == null) {
                return false; // Client has no JWKS configured
            }

            JWKSet jwkSet = JWKSet.parse(jwksJson.encode());
            String keyId = signedJWT.getHeader().getKeyID();
            
            JWK jwk = null;
            if (keyId != null) {
                jwk = jwkSet.getKeyByKeyId(keyId);
            } else if (jwkSet.getKeys().size() == 1) {
                jwk = jwkSet.getKeys().get(0);
            }

            if (jwk == null || !(jwk instanceof RSAKey)) {
                return false;
            }

            RSASSAVerifier verifier = new RSASSAVerifier((RSAKey) jwk);
            return signedJWT.verify(verifier);

        } catch (Exception e) {
            e.printStackTrace();
            return false;
        }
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

    @POST
    @Path("/revoke")
    @Consumes(MediaType.APPLICATION_FORM_URLENCODED)
    @Produces(MediaType.APPLICATION_JSON)
    public Response revoke(
            @FormParam("token") String token,
            @FormParam("token_type_hint") String tokenTypeHint) {
        // RFC 7009 compliant token revocation simulation
        return Response.ok(new JsonObject().put("status", "success").encode()).build();
    }
}
