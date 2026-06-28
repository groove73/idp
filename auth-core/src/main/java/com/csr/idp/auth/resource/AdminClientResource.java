package com.csr.idp.auth.resource;

import com.csr.idp.auth.model.OAuthClient;
import io.quarkus.hibernate.orm.panache.PanacheQuery;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Path("/admin/clients")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class AdminClientResource {

    public static class ClientPageResponse {
        public List<ClientResponse> content;
        public long totalElements;
        public int page;
        public int size;

        public ClientPageResponse(List<OAuthClient> clients, long total, int page, int size) {
            this.content = clients.stream().map(ClientResponse::new).collect(Collectors.toList());
            this.totalElements = total;
            this.page = page;
            this.size = size;
        }
    }

    public static class TokenSettings {
        public String[] grantTypes;
        public String[] audiences;
        public String jwks;
    }

    public static class ClientResponse {
        public String clientId;
        public String clientName;
        public String[] redirectUris;
        public String[] allowedScopes;
        public String[] grantTypes;
        public String[] audiences;
        public String jwks;
        public String tokenSettings;
        public String createdAt;
        public String tokenAuthMethod;
        public String email;

        public ClientResponse(OAuthClient client) {
            this.clientId = client.clientId;
            this.clientName = client.clientName;
            this.redirectUris = client.redirectUris;
            this.allowedScopes = client.allowedScopes;
            this.createdAt = client.createdAt != null ? client.createdAt.toString() : null;
            // Infer auth method. Simplification for UI compatibility.
            this.tokenAuthMethod = client.clientSecretHash != null && !client.clientSecretHash.isEmpty() ? "CLIENT_SECRET_BASIC" : "NONE";

            // Resolve email if linked to user UUID
            try {
                java.util.UUID userUuid = java.util.UUID.fromString(client.clientId);
                com.csr.idp.auth.model.User user = com.csr.idp.auth.model.User.findById(userUuid);
                if (user != null) {
                    this.email = user.email;
                }
            } catch (Exception e) {
                // Ignore
            }

            if (this.email == null && client.clientName != null) {
                if (client.clientName.endsWith("-m2m")) {
                    this.email = client.clientName.substring(0, client.clientName.length() - 4);
                } else if (client.clientName.contains("@")) {
                    this.email = client.clientName;
                }
            }
            
            // Parse tokenSettings
            this.tokenSettings = client.tokenSettings;
            if (this.tokenSettings != null && !this.tokenSettings.isEmpty() && !this.tokenSettings.equals("{}")) {
                try {
                    io.vertx.core.json.JsonObject json = new io.vertx.core.json.JsonObject(this.tokenSettings);
                    if (json.containsKey("grantTypes")) {
                        io.vertx.core.json.JsonArray arr = json.getJsonArray("grantTypes");
                        this.grantTypes = new String[arr.size()];
                        for (int i=0; i<arr.size(); i++) this.grantTypes[i] = arr.getString(i);
                    }
                    if (json.containsKey("audiences")) {
                        io.vertx.core.json.JsonArray arr = json.getJsonArray("audiences");
                        this.audiences = new String[arr.size()];
                        for (int i=0; i<arr.size(); i++) this.audiences[i] = arr.getString(i);
                    }
                    if (json.containsKey("jwks")) {
                        this.jwks = json.getString("jwks");
                    }
                    if (json.containsKey("tokenAuthMethod")) {
                        this.tokenAuthMethod = json.getString("tokenAuthMethod");
                    }
                } catch (Exception e) {
                    // ignore
                }
            }
            if (this.grantTypes == null) this.grantTypes = new String[0];
            if (this.audiences == null) this.audiences = new String[0];
        }
    }

    public static class CreateClientRequest {
        public String clientId;
        public String clientName;
        public String clientSecret;
        public String[] redirectUris;
        public String[] allowedScopes;
        public String[] grantTypes;
        public String[] audiences;
        public String jwks;
        public String tokenAuthMethod;
    }

    @GET
    public Response getClients(@QueryParam("page") @DefaultValue("0") int page,
                               @QueryParam("size") @DefaultValue("20") int size,
                               @QueryParam("q") String query) {
        PanacheQuery<OAuthClient> clientQuery;
        if (query != null && !query.trim().isEmpty()) {
            clientQuery = OAuthClient.find("clientId like ?1 or clientName like ?1", "%" + query + "%");
        } else {
            clientQuery = OAuthClient.findAll();
        }
        
        long total = clientQuery.count();
        List<OAuthClient> clients = clientQuery.page(page, size).list();
        
        return Response.ok(new ClientPageResponse(clients, total, page, size)).build();
    }

    @GET
    @Path("/{clientId}")
    public Response getClient(@PathParam("clientId") String clientId) {
        OAuthClient client = OAuthClient.findById(clientId);
        if (client == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        return Response.ok(new ClientResponse(client)).build();
    }

    @POST
    @Transactional
    public Response createClient(CreateClientRequest request) {
        if (request.clientId == null || request.clientId.isEmpty()) {
            request.clientId = UUID.randomUUID().toString();
        }
        if (OAuthClient.findById(request.clientId) != null) {
            return Response.status(Response.Status.CONFLICT).entity("Client ID already exists").build();
        }

        OAuthClient client = new OAuthClient();
        client.clientId = request.clientId;
        client.clientName = request.clientName != null ? request.clientName : "New Client";
        client.clientSecretHash = request.clientSecret != null ? request.clientSecret : ""; // In real world, hash this!
        client.redirectUris = request.redirectUris != null ? request.redirectUris : new String[0];
        client.allowedScopes = request.allowedScopes != null ? request.allowedScopes : new String[0];
        client.createdAt = OffsetDateTime.now();
        io.vertx.core.json.JsonObject tokenSettings = new io.vertx.core.json.JsonObject();
        if (request.grantTypes != null) tokenSettings.put("grantTypes", new io.vertx.core.json.JsonArray(java.util.Arrays.asList(request.grantTypes)));
        if (request.audiences != null) tokenSettings.put("audiences", new io.vertx.core.json.JsonArray(java.util.Arrays.asList(request.audiences)));
        if (request.jwks != null) tokenSettings.put("jwks", request.jwks);
        if (request.tokenAuthMethod != null) tokenSettings.put("tokenAuthMethod", request.tokenAuthMethod);
        
        client.tokenSettings = tokenSettings.encode();
        client.persist();

        return Response.status(Response.Status.CREATED).entity(new ClientResponse(client)).build();
    }

    @PUT
    @Path("/{clientId}")
    @Transactional
    public Response updateClient(@PathParam("clientId") String clientId, CreateClientRequest request) {
        OAuthClient client = OAuthClient.findById(clientId);
        if (client == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }

        if (request.clientName != null) client.clientName = request.clientName;
        if (request.redirectUris != null) client.redirectUris = request.redirectUris;
        if (request.allowedScopes != null) client.allowedScopes = request.allowedScopes;
        if (request.clientSecret != null && !request.clientSecret.isEmpty()) {
            client.clientSecretHash = request.clientSecret; // Hash in real world
        }

        io.vertx.core.json.JsonObject tokenSettings = client.tokenSettings != null && !client.tokenSettings.isEmpty() && !client.tokenSettings.equals("{}") ?
            new io.vertx.core.json.JsonObject(client.tokenSettings) : new io.vertx.core.json.JsonObject();
        
        if (request.grantTypes != null) tokenSettings.put("grantTypes", new io.vertx.core.json.JsonArray(java.util.Arrays.asList(request.grantTypes)));
        if (request.audiences != null) tokenSettings.put("audiences", new io.vertx.core.json.JsonArray(java.util.Arrays.asList(request.audiences)));
        if (request.jwks != null) tokenSettings.put("jwks", request.jwks);
        if (request.tokenAuthMethod != null) tokenSettings.put("tokenAuthMethod", request.tokenAuthMethod);

        client.tokenSettings = tokenSettings.encode();
        client.persist();
        return Response.ok(new ClientResponse(client)).build();
    }

    @DELETE
    @Path("/{clientId}")
    @Transactional
    public Response deleteClient(@PathParam("clientId") String clientId) {
        OAuthClient client = OAuthClient.findById(clientId);
        if (client == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        client.delete();
        return Response.noContent().build();
    }
}
