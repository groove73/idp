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
import java.time.OffsetDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

@ApplicationScoped
public class CryptoAgilityCore {

    static {
        if (Security.getProvider("BC") == null) {
            Security.addProvider(new BouncyCastleProvider());
        }
    }

    public static class KeyRecord {
        public String kid;
        public String algorithm;
        public KeyPair keyPair;
        public boolean active;
        public OffsetDateTime createdAt;
        public String tenantId;
    }

    @ConfigProperty(name = "pqc.enabled", defaultValue = "true")
    boolean pqcEnabled;

    @ConfigProperty(name = "pqc.hybrid.algorithm", defaultValue = "ML-DSA-65")
    String pqcAlgorithm;

    private final Map<String, KeyRecord> keyStore = new ConcurrentHashMap<>();

    @PostConstruct
    public void init() {
        try {
            // Initial keys
            generateKey("RS256", null, null);
            if (pqcEnabled) {
                generateKey(pqcAlgorithm, null, null);
            }
        } catch (Exception e) {
            throw new RuntimeException("Failed to initialize cryptographic keys", e);
        }
    }

    public KeyRecord generateKey(String algorithm, String customKid, String tenantId) throws Exception {
        String actualKid = customKid != null ? customKid : UUID.randomUUID().toString();
        KeyPairGenerator kpg;
        if ("RS256".equals(algorithm)) {
            kpg = KeyPairGenerator.getInstance("RSA");
            kpg.initialize(2048);
        } else {
            kpg = KeyPairGenerator.getInstance(algorithm, "BC");
        }

        KeyPair kp = kpg.generateKeyPair();

        // Deactivate older keys of the same algorithm (simplified active key management)
        keyStore.values().stream()
                .filter(k -> k.algorithm.equals(algorithm) && k.active)
                .forEach(k -> k.active = false);

        KeyRecord record = new KeyRecord();
        record.kid = actualKid;
        record.algorithm = algorithm;
        record.keyPair = kp;
        record.active = true;
        record.createdAt = OffsetDateTime.now();
        record.tenantId = tenantId;
        
        keyStore.put(record.kid, record);
        return record;
    }

    public List<KeyRecord> getAllKeys() {
        return new ArrayList<>(keyStore.values());
    }

    public KeyRecord getKey(String kid) {
        return keyStore.get(kid);
    }

    public void deactivateKey(String kid) {
        KeyRecord record = keyStore.get(kid);
        if (record != null) {
            record.active = false;
        }
    }

    public void deleteKey(String kid) {
        keyStore.remove(kid);
    }

    private KeyRecord getActiveRsaKey() {
        return keyStore.values().stream()
                .filter(k -> "RS256".equals(k.algorithm) && k.active)
                .findFirst().orElse(null);
    }

    private KeyRecord getActiveMldsaKey() {
        return keyStore.values().stream()
                .filter(k -> pqcAlgorithm.equals(k.algorithm) && k.active)
                .findFirst().orElse(null);
    }

    public String getRsaKeyId() {
        KeyRecord rsa = getActiveRsaKey();
        return rsa != null ? rsa.kid : null;
    }

    public String getMldsaKeyId() {
        KeyRecord mldsa = getActiveMldsaKey();
        return mldsa != null ? mldsa.kid : null;
    }

    public RSAPublicKey getRsaPublicKey() {
        KeyRecord rsa = getActiveRsaKey();
        return rsa != null ? (RSAPublicKey) rsa.keyPair.getPublic() : null;
    }

    public byte[] getMldsaPublicKeyBytes() {
        KeyRecord mldsa = getActiveMldsaKey();
        return mldsa != null ? mldsa.keyPair.getPublic().getEncoded() : null;
    }

    public boolean isPqcEnabled() {
        return pqcEnabled;
    }

    public String issueAccessToken(String userId, String clientId, List<String> scopes, List<String> audiences, long lifespanSeconds) throws Exception {
        Date now = new Date();
        Date exp = new Date(now.getTime() + lifespanSeconds * 1000);

        JWTClaimsSet.Builder claimsBuilder = new JWTClaimsSet.Builder()
                .subject(userId)
                .claim("client_id", clientId)
                .claim("scope", String.join(" ", scopes))
                .issuer("csr-idp")
                .issueTime(now)
                .expirationTime(exp)
                .jwtID(UUID.randomUUID().toString());

        if (audiences != null && !audiences.isEmpty()) {
            claimsBuilder.audience(audiences);
        }

        JWTClaimsSet claimsSet = claimsBuilder.build();

        KeyRecord rsa = getActiveRsaKey();
        if (rsa == null) throw new IllegalStateException("No active RSA key found");

        JWSHeader.Builder headerBuilder = new JWSHeader.Builder(JWSAlgorithm.RS256)
                .keyID(rsa.kid);

        KeyRecord mldsa = getActiveMldsaKey();
        if (pqcEnabled && mldsa != null) {
            byte[] payloadBytes = claimsSet.toString().getBytes(StandardCharsets.UTF_8);
            byte[] pqcSigBytes = signMldsa(payloadBytes, mldsa.keyPair.getPrivate());
            String pqcSigB64 = Base64.getUrlEncoder().withoutPadding().encodeToString(pqcSigBytes);

            headerBuilder.customParam("pqc_sig", pqcSigB64);
            headerBuilder.customParam("pqc_kid", mldsa.kid);
        }

        SignedJWT signedJWT = new SignedJWT(headerBuilder.build(), claimsSet);
        JWSSigner signer = new RSASSASigner((RSAPrivateKey) rsa.keyPair.getPrivate());
        signedJWT.sign(signer);

        return signedJWT.serialize();
    }

    public String issueRefreshToken(String userId, String clientId, List<String> scopes, List<String> audiences, long lifespanSeconds) throws Exception {
        Date now = new Date();
        Date exp = new Date(now.getTime() + lifespanSeconds * 1000);

        JWTClaimsSet.Builder claimsBuilder = new JWTClaimsSet.Builder()
                .subject(userId)
                .claim("client_id", clientId)
                .claim("scope", String.join(" ", scopes))
                .claim("token_type", "refresh")
                .issuer("csr-idp")
                .issueTime(now)
                .expirationTime(exp)
                .jwtID(UUID.randomUUID().toString());

        if (audiences != null && !audiences.isEmpty()) {
            claimsBuilder.audience(audiences);
        }

        JWTClaimsSet claimsSet = claimsBuilder.build();

        KeyRecord rsa = getActiveRsaKey();
        if (rsa == null) throw new IllegalStateException("No active RSA key found");

        JWSHeader header = new JWSHeader.Builder(JWSAlgorithm.RS256)
                .keyID(rsa.kid)
                .build();

        SignedJWT signedJWT = new SignedJWT(header, claimsSet);
        JWSSigner signer = new RSASSASigner((RSAPrivateKey) rsa.keyPair.getPrivate());
        signedJWT.sign(signer);

        return signedJWT.serialize();
    }

    private byte[] signMldsa(byte[] data, PrivateKey privateKey) throws Exception {
        Signature sig = Signature.getInstance(pqcAlgorithm, "BC");
        sig.initSign(privateKey);
        sig.update(data);
        return sig.sign();
    }

    public boolean verifyMldsa(byte[] data, byte[] signatureBytes, String kid) throws Exception {
        KeyRecord mldsa = keyStore.get(kid);
        if (mldsa == null) return false;
        Signature sig = Signature.getInstance(mldsa.algorithm, "BC");
        sig.initVerify(mldsa.keyPair.getPublic());
        sig.update(data);
        return sig.verify(signatureBytes);
    }
}
