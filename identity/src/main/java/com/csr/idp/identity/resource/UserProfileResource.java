package com.csr.idp.identity.resource;

import com.csr.idp.identity.model.User;
import com.csr.idp.identity.util.Argon2idHasher;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.*;
import java.time.OffsetDateTime;
import java.util.UUID;

@Path("/users")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class UserProfileResource {

    public static class CreateUserRequest {
        public String email;
        public String password;
    }

    public static class UpdateUserRequest {
        public String email;
        public String password;
        public String status;
    }

    public static class UserResponse {
        public UUID userId;
        public String email;
        public String status;
        public OffsetDateTime createdAt;
        public OffsetDateTime updatedAt;

        public UserResponse(User user) {
            this.userId = user.userId;
            this.email = user.email;
            this.status = user.status;
            this.createdAt = user.createdAt;
            this.updatedAt = user.updatedAt;
        }
    }

    @POST
    @Transactional
    public Response createUser(CreateUserRequest request) {
        if (request.email == null || request.password == null) {
            return Response.status(Response.Status.BAD_REQUEST).entity("Email and password are required").build();
        }

        User existing = User.findByEmail(request.email);
        if (existing != null) {
            return Response.status(Response.Status.CONFLICT).entity("Email already registered").build();
        }

        User user = new User();
        user.email = request.email;
        user.passwordHash = Argon2idHasher.hash(request.password);
        user.status = "ACTIVE";
        user.createdAt = OffsetDateTime.now();
        user.updatedAt = OffsetDateTime.now();
        user.persist();

        return Response.status(Response.Status.CREATED).entity(new UserResponse(user)).build();
    }

    @GET
    @Path("/{id}")
    public Response getUser(@PathParam("id") UUID id) {
        User user = User.findById(id);
        if (user == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        return Response.ok(new UserResponse(user)).build();
    }

    @GET
    @Path("/email/{email}")
    public Response getUserByEmail(@PathParam("email") String email) {
        User user = User.findByEmail(email);
        if (user == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        return Response.ok(new UserResponse(user)).build();
    }

    @PUT
    @Path("/{id}")
    @Transactional
    public Response updateUser(@PathParam("id") UUID id, UpdateUserRequest request) {
        User user = User.findById(id);
        if (user == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }

        if (request.email != null) {
            user.email = request.email;
        }
        if (request.password != null) {
            user.passwordHash = Argon2idHasher.hash(request.password);
        }
        if (request.status != null) {
            user.status = request.status;
        }
        user.updatedAt = OffsetDateTime.now();

        return Response.ok(new UserResponse(user)).build();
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
