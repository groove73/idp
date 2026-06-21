package com.csr.idp.token.crypto;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.JWSSigner;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import jakarta.annotation.PostConstruct;
import jakarta.enterprise.context.ApplicationScoped;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.eclipse.microprofile.config.inject.ConfigProperty;

import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.util.*;

@ApplicationScoped
public class CryptoAgilityCore {

    static {
        if (Security.getProvider("BC") == null) {
            Security.addProvider(new BouncyCastleProvider());
        }
    }

    @ConfigProperty(name = "pqc.enabled", defaultValue = "true")
    boolean pqcEnabled;

    @ConfigProperty(name = "pqc.hybrid.algorithm", defaultValue = "ML-DSA-65")
    String pqcAlgorithm;

    private KeyPair rsaKeyPair;
    private KeyPair mldsaKeyPair;
    private String rsaKeyId;
    private String mldsaKeyId;

    @PostConstruct
    public void init() {
        try {
            // Generate RSA KeyPair (RS256)
            KeyPairGenerator rsaKpg = KeyPairGenerator.getInstance("RSA");
            rsaKpg.initialize(2048);
            this.rsaKeyPair = rsaKpg.generateKeyPair();
            this.rsaKeyId = UUID.randomUUID().toString();

            if (pqcEnabled) {
                // Generate ML-DSA-65 KeyPair
                KeyPairGenerator mldsaKpg = KeyPairGenerator.getInstance(pqcAlgorithm, "BC");
                this.mldsaKeyPair = mldsaKpg.generateKeyPair();
                this.mldsaKeyId = rsaKeyId + "-mldsa";
            }
        } catch (Exception e) {
            throw new RuntimeException("Failed to initialize cryptographic keys", e);
        }
    }

    public String getRsaKeyId() {
        return rsaKeyId;
    }

    public String getMldsaKeyId() {
        return mldsaKeyId;
    }

    public RSAPublicKey getRsaPublicKey() {
        return (RSAPublicKey) rsaKeyPair.getPublic();
    }

    public byte[] getMldsaPublicKeyBytes() {
        return mldsaKeyPair != null ? mldsaKeyPair.getPublic().getEncoded() : null;
    }

    public boolean isPqcEnabled() {
        return pqcEnabled;
    }

    /**
     * Issue Access Token with RS256 and optional ML-DSA-65 hybrid signature.
     */
    public String issueAccessToken(String userId, String clientId, List<String> scopes, long lifespanSeconds) throws Exception {
        Date now = new Date();
        Date exp = new Date(now.getTime() + lifespanSeconds * 1000);

        JWTClaimsSet claimsSet = new JWTClaimsSet.Builder()
                .subject(userId)
                .claim("client_id", clientId)
                .claim("scope", String.join(" ", scopes))
                .issuer("csr-idp")
                .issueTime(now)
                .expirationTime(exp)
                .jwtID(UUID.randomUUID().toString())
                .build();

        JWSHeader.Builder headerBuilder = new JWSHeader.Builder(JWSAlgorithm.RS256)
                .keyID(rsaKeyId);

        if (pqcEnabled && mldsaKeyPair != null) {
            // ML-DSA signature on the claims payload
            byte[] payloadBytes = claimsSet.toString().getBytes(StandardCharsets.UTF_8);
            byte[] pqcSigBytes = signMldsa(payloadBytes);
            String pqcSigB64 = Base64.getUrlEncoder().withoutPadding().encodeToString(pqcSigBytes);

            headerBuilder.customParam("pqc_sig", pqcSigB64);
            headerBuilder.customParam("pqc_kid", mldsaKeyId);
        }

        SignedJWT signedJWT = new SignedJWT(headerBuilder.build(), claimsSet);
        JWSSigner signer = new RSASSASigner((RSAPrivateKey) rsaKeyPair.getPrivate());
        signedJWT.sign(signer);

        return signedJWT.serialize();
    }

    /**
     * Issue Refresh Token (signed with RSA, optionally containing hybrid metadata)
     */
    public String issueRefreshToken(String userId, String clientId, List<String> scopes, long lifespanSeconds) throws Exception {
        // Refresh token is standard signed JWT with longer lifespan
        Date now = new Date();
        Date exp = new Date(now.getTime() + lifespanSeconds * 1000);

        JWTClaimsSet claimsSet = new JWTClaimsSet.Builder()
                .subject(userId)
                .claim("client_id", clientId)
                .claim("scope", String.join(" ", scopes))
                .claim("token_type", "refresh")
                .issuer("csr-idp")
                .issueTime(now)
                .expirationTime(exp)
                .jwtID(UUID.randomUUID().toString())
                .build();

        JWSHeader header = new JWSHeader.Builder(JWSAlgorithm.RS256)
                .keyID(rsaKeyId)
                .build();

        SignedJWT signedJWT = new SignedJWT(header, claimsSet);
        JWSSigner signer = new RSASSASigner((RSAPrivateKey) rsaKeyPair.getPrivate());
        signedJWT.sign(signer);

        return signedJWT.serialize();
    }

    private byte[] signMldsa(byte[] data) throws Exception {
        Signature sig = Signature.getInstance(pqcAlgorithm, "BC");
        sig.initSign(mldsaKeyPair.getPrivate());
        sig.update(data);
        return sig.sign();
    }

    public boolean verifyMldsa(byte[] data, byte[] signatureBytes) throws Exception {
        if (mldsaKeyPair == null) return false;
        Signature sig = Signature.getInstance(pqcAlgorithm, "BC");
        sig.initVerify(mldsaKeyPair.getPublic());
        sig.update(data);
        return sig.verify(signatureBytes);
    }
}
