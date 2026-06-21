package com.csr.idp.token.rest;

import com.csr.idp.token.crypto.CryptoAgilityCore;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.jwk.JWK;
import com.nimbusds.jose.jwk.KeyUse;
import com.nimbusds.jose.jwk.RSAKey;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

import java.util.*;

@Path("/")
public class JwksResource {

    @Inject
    CryptoAgilityCore cryptoAgilityCore;

    @GET
    @Path("jwks")
    @Produces(MediaType.APPLICATION_JSON)
    public Map<String, Object> getJwks() {
        return buildJwks();
    }

    @GET
    @Path(".well-known/jwks.json")
    @Produces(MediaType.APPLICATION_JSON)
    public Map<String, Object> getWellKnownJwks() {
        return buildJwks();
    }

    private Map<String, Object> buildJwks() {
        Map<String, Object> jwks = new LinkedHashMap<>();
        List<Map<String, Object>> keys = new ArrayList<>();

        // Add RSA Key
        JWK rsaJwk = new RSAKey.Builder(cryptoAgilityCore.getRsaPublicKey())
                .keyID(cryptoAgilityCore.getRsaKeyId())
                .algorithm(JWSAlgorithm.RS256)
                .keyUse(KeyUse.SIGNATURE)
                .build();
        keys.add(rsaJwk.toJSONObject());

        // Add ML-DSA Key if enabled
        if (cryptoAgilityCore.isPqcEnabled() && cryptoAgilityCore.getMldsaPublicKeyBytes() != null) {
            Map<String, Object> mldsaJwk = new LinkedHashMap<>();
            mldsaJwk.put("kty", "PQ");
            mldsaJwk.put("alg", "ML-DSA-65");
            mldsaJwk.put("use", "sig");
            mldsaJwk.put("kid", cryptoAgilityCore.getMldsaKeyId());
            mldsaJwk.put("pub", Base64.getUrlEncoder().withoutPadding().encodeToString(cryptoAgilityCore.getMldsaPublicKeyBytes()));
            keys.add(mldsaJwk);
        }

        jwks.put("keys", keys);
        return jwks;
    }
}
