package com.csr.idp.token;

import com.csr.idp.token.crypto.CryptoAgilityCore;
import com.nimbusds.jwt.SignedJWT;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

@QuarkusTest
public class TokenServiceTest {

    @Inject
    CryptoAgilityCore cryptoAgilityCore;

    @Test
    public void testTokenGenerationAndPqcSignature() throws Exception {
        String userId = "user-123";
        String clientId = "client-abc";
        List<String> scopes = List.of("openid", "profile");

        String token = cryptoAgilityCore.issueAccessToken(userId, clientId, scopes, List.of("default"), 900);
        assertNotNull(token);

        SignedJWT signedJWT = SignedJWT.parse(token);
        assertEquals(userId, signedJWT.getJWTClaimsSet().getSubject());
        assertEquals(clientId, signedJWT.getJWTClaimsSet().getClaim("client_id"));
        assertEquals("openid profile", signedJWT.getJWTClaimsSet().getClaim("scope"));

        // Verify hybrid PQC signature existence
        if (cryptoAgilityCore.isPqcEnabled()) {
            Map<String, Object> header = signedJWT.getHeader().toJSONObject();
            assertTrue(header.containsKey("pqc_sig"));
            assertTrue(header.containsKey("pqc_kid"));

            String pqcSigB64 = (String) header.get("pqc_sig");
            byte[] pqcSigBytes = java.util.Base64.getUrlDecoder().decode(pqcSigB64);
            byte[] payloadBytes = signedJWT.getJWTClaimsSet().toString()
                    .getBytes(java.nio.charset.StandardCharsets.UTF_8);

            String pqcKid = (String) header.get("pqc_kid");
            boolean isPqcValid = cryptoAgilityCore.verifyMldsa(payloadBytes, pqcSigBytes, pqcKid);
            assertTrue(isPqcValid, "Hybrid ML-DSA signature should be valid");
        }
    }

    @Test
    public void testRefreshTokenGeneration() throws Exception {
        String userId = "user-123";
        String clientId = "client-abc";
        List<String> scopes = List.of("openid", "offline_access");

        String refreshToken = cryptoAgilityCore.issueRefreshToken(userId, clientId, scopes, List.of("default"), 2592000);
        assertNotNull(refreshToken);

        SignedJWT signedJWT = SignedJWT.parse(refreshToken);
        assertEquals("refresh", signedJWT.getJWTClaimsSet().getClaim("token_type"));
    }
}
