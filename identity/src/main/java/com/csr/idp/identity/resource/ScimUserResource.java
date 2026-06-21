package com.csr.idp.identity.resource;

import com.csr.idp.identity.model.User;
import com.csr.idp.identity.util.Argon2idHasher;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.*;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@Path("/scim/v2/Users")
@Produces("application/scim+json")
@Consumes("application/scim+json")
public class ScimUserResource {

    // SCIM 2.0 DTO
    public static class ScimUser {
        public List<String> schemas = Collections.singletonList("urn:ietf:params:scim:schemas:core:2.0:User");
        public String id;
        public String userName;
        public List<ScimEmail> emails;
        public boolean active;
        public ScimMeta meta;

        public ScimUser() {}

        public ScimUser(User user) {
            this.id = user.userId.toString();
            this.userName = user.email;
            this.emails = Collections.singletonList(new ScimEmail(user.email));
            this.active = "ACTIVE".equalsIgnoreCase(user.status);
            this.meta = new ScimMeta(user.createdAt, user.updatedAt);
        }
    }

    public static class ScimEmail {
        public String value;
        public String type = "work";
        public boolean primary = true;

        public ScimEmail() {}
        public ScimEmail(String value) {
            this.value = value;
        }
    }

    public static class ScimMeta {
        public String resourceType = "User";
        public String created;
        public String lastModified;

        public ScimMeta() {}
        public ScimMeta(OffsetDateTime created, OffsetDateTime lastModified) {
            this.created = created != null ? created.format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null;
            this.lastModified = lastModified != null ? lastModified.format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null;
        }
    }

    // SCIM List Response DTO
    public static class ScimListResponse {
        public List<String> schemas = Collections.singletonList("urn:ietf:params:scim:api:messages:2.0:ListResponse");
        public int totalResults;
        public int startIndex = 1;
        public int itemsPerPage;
        public List<ScimUser> Resources;

        public ScimListResponse(List<User> users) {
            this.totalResults = users.size();
            this.itemsPerPage = users.size();
            this.Resources = users.stream().map(ScimUser::new).collect(Collectors.toList());
        }
    }

    // Request payload for creating a SCIM user
    public static class CreateScimUserRequest {
        public String userName;
        public String password;
        public List<ScimEmail> emails;
        public boolean active = true;
    }

    @GET
    public Response getUsers(@QueryParam("filter") String filter) {
        List<User> users;
        if (filter != null && filter.contains("userName eq")) {
            // Basic parsing for filter like: userName eq "bjensen@example.com"
            String email = filter.substring(filter.indexOf("\"") + 1, filter.lastIndexOf("\""));
            User user = User.findByEmail(email);
            users = user != null ? Collections.singletonList(user) : Collections.emptyList();
        } else {
            users = User.listAll();
        }
        return Response.ok(new ScimListResponse(users)).build();
    }

    @GET
    @Path("/{id}")
    public Response getUser(@PathParam("id") UUID id) {
        User user = User.findById(id);
        if (user == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        return Response.ok(new ScimUser(user)).build();
    }

    @POST
    @Transactional
    public Response createUser(CreateScimUserRequest request) {
        String email = request.userName;
        if (email == null && request.emails != null && !request.emails.isEmpty()) {
            email = request.emails.get(0).value;
        }

        if (email == null) {
            return Response.status(Response.Status.BAD_REQUEST).entity("userName or emails is required").build();
        }

        User existing = User.findByEmail(email);
        if (existing != null) {
            return Response.status(Response.Status.CONFLICT).entity("User already exists").build();
        }

        User user = new User();
        user.email = email;
        user.passwordHash = Argon2idHasher.hash(request.password != null ? request.password : UUID.randomUUID().toString());
        user.status = request.active ? "ACTIVE" : "INACTIVE";
        user.createdAt = OffsetDateTime.now();
        user.updatedAt = OffsetDateTime.now();
        user.persist();

        return Response.status(Response.Status.CREATED).entity(new ScimUser(user)).build();
    }

    @PUT
    @Path("/{id}")
    @Transactional
    public Response updateUser(@PathParam("id") UUID id, CreateScimUserRequest request) {
        User user = User.findById(id);
        if (user == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }

        String email = request.userName;
        if (email == null && request.emails != null && !request.emails.isEmpty()) {
            email = request.emails.get(0).value;
        }

        if (email != null) {
            user.email = email;
        }
        if (request.password != null) {
            user.passwordHash = Argon2idHasher.hash(request.password);
        }
        user.status = request.active ? "ACTIVE" : "INACTIVE";
        user.updatedAt = OffsetDateTime.now();

        return Response.ok(new ScimUser(user)).build();
    }

    @DELETE
    @Path("/{id}")
    @Transactional
    public Response deleteUser(@PathParam("id") UUID id) {
        User user = User.findById(id);
        if (user == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        user.delete();
        return Response.noContent().build();
    }
}
