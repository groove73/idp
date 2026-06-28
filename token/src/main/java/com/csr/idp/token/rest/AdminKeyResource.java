package com.csr.idp.token.rest;

import com.csr.idp.token.crypto.CryptoAgilityCore;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.List;
import java.util.stream.Collectors;

@Path("/admin/keys")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class AdminKeyResource {

    @Inject
    CryptoAgilityCore cryptoAgilityCore;

    public static class KeyResponse {
        public String kid;
        public String algorithm;
        public boolean active;
        public String createdAt;
        public String tenantId;
        public String publicKey;
        public String privateKey;

        public KeyResponse(CryptoAgilityCore.KeyRecord record) {
            this.kid = record.kid;
            this.algorithm = record.algorithm;
            this.active = record.active;
            this.createdAt = record.createdAt != null ? record.createdAt.toString() : null;
            this.tenantId = record.tenantId;
            if (record.keyPair != null) {
                if (record.keyPair.getPublic() != null) {
                    this.publicKey = java.util.Base64.getEncoder().encodeToString(record.keyPair.getPublic().getEncoded());
                }
                if (record.keyPair.getPrivate() != null) {
                    this.privateKey = java.util.Base64.getEncoder().encodeToString(record.keyPair.getPrivate().getEncoded());
                }
            }
        }
    }

    public static class GenerateKeyRequest {
        public String kid;
        public String algorithm;
        public String tenantId;
        public Integer expiresInDays;
        public String publicKey;
        public String privateKey;
    }

    @GET
    public Response getKeys() {
        List<KeyResponse> keys = cryptoAgilityCore.getAllKeys().stream()
                .map(KeyResponse::new)
                .collect(Collectors.toList());
        return Response.ok(keys).build();
    }

    @GET
    @Path("/{kid}")
    public Response getKey(@PathParam("kid") String kid) {
        CryptoAgilityCore.KeyRecord record = cryptoAgilityCore.getKey(kid);
        if (record == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        return Response.ok(new KeyResponse(record)).build();
    }

    @POST
    @Path("/generate")
    public Response generateKey(GenerateKeyRequest request) {
        try {
            String algo = request.algorithm != null ? request.algorithm : "RS256";
            CryptoAgilityCore.KeyRecord record = cryptoAgilityCore.generateKey(algo, request.kid, request.tenantId);
            return Response.status(Response.Status.CREATED).entity(new KeyResponse(record)).build();
        } catch (Exception e) {
            return Response.status(Response.Status.INTERNAL_SERVER_ERROR)
                    .entity("Failed to generate key: " + e.getMessage())
                    .build();
        }
    }

    @PUT
    @Path("/{kid}/deactivate")
    public Response deactivateKey(@PathParam("kid") String kid) {
        CryptoAgilityCore.KeyRecord record = cryptoAgilityCore.getKey(kid);
        if (record == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        cryptoAgilityCore.deactivateKey(kid);
        return Response.ok(new KeyResponse(cryptoAgilityCore.getKey(kid))).build();
    }

    @DELETE
    @Path("/{kid}")
    public Response deleteKey(@PathParam("kid") String kid) {
        CryptoAgilityCore.KeyRecord record = cryptoAgilityCore.getKey(kid);
        if (record == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        cryptoAgilityCore.deleteKey(kid);
        return Response.noContent().build();
    }
}
