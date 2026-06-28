package com.csr.idp.identity.resource;

import com.csr.idp.identity.model.User;
import com.csr.idp.identity.util.Argon2idHasher;
import io.quarkus.hibernate.orm.panache.PanacheQuery;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Path("/admin/users")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class AdminUserResource {

    public static class UserPageResponse {
        public List<UserResponse> content;
        public long totalElements;
        public int page;
        public int size;

        public UserPageResponse(List<User> users, long total, int page, int size) {
            this.content = users.stream().map(UserResponse::new).collect(Collectors.toList());
            this.totalElements = total;
            this.page = page;
            this.size = size;
        }
    }

    public static class UserResponse {
        public UUID id;
        public String email;
        public String status;
        public String lastLoginIp;
        public String lastLoginAt;
        public String createdAt;

        public UserResponse(User user) {
            this.id = user.userId;
            this.email = user.email;
            this.status = user.status;
            this.lastLoginIp = null;
            this.lastLoginAt = null;
            this.createdAt = user.createdAt != null ? user.createdAt.toString() : null;
        }
    }

    public static class CreateUserRequest {
        public String email;
        public String password;
        public String status;
    }

    public static class UpdateStatusRequest {
        public String status;
    }

    @GET
    public Response getUsers(@QueryParam("page") @DefaultValue("0") int page,
                             @QueryParam("size") @DefaultValue("20") int size,
                             @QueryParam("q") String query) {
        PanacheQuery<User> userQuery;
        if (query != null && !query.trim().isEmpty()) {
            userQuery = User.find("email like ?1", "%" + query + "%");
        } else {
            userQuery = User.findAll();
        }
        
        long total = userQuery.count();
        List<User> users = userQuery.page(page, size).list();
        
        return Response.ok(new UserPageResponse(users, total, page, size)).build();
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

    @POST
    @Transactional
    public Response createUser(CreateUserRequest request) {
        if (request.email == null || request.password == null) {
            return Response.status(Response.Status.BAD_REQUEST).entity("Email and password are required").build();
        }
        if (User.findByEmail(request.email) != null) {
            return Response.status(Response.Status.CONFLICT).entity("Email already exists").build();
        }

        User user = new User();
        user.email = request.email;
        user.passwordHash = Argon2idHasher.hash(request.password);
        user.status = request.status != null ? request.status : "ACTIVE";
        user.createdAt = OffsetDateTime.now();
        user.updatedAt = OffsetDateTime.now();
        user.persist();

        return Response.status(Response.Status.CREATED).entity(new UserResponse(user)).build();
    }

    @PUT
    @Path("/{id}/status")
    @Transactional
    public Response updateStatus(@PathParam("id") UUID id, UpdateStatusRequest request) {
        User user = User.findById(id);
        if (user == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        if (request.status == null) {
            return Response.status(Response.Status.BAD_REQUEST).entity("Status is required").build();
        }

        user.status = request.status;
        user.updatedAt = OffsetDateTime.now();
        user.persist();
        return Response.ok(new UserResponse(user)).build();
    }

    @POST
    @Path("/{id}/credential/unlock")
    @Transactional
    public Response unlockUser(@PathParam("id") UUID id) {
        User user = User.findById(id);
        if (user == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        user.status = "ACTIVE"; // or reset login attempts if stored
        user.updatedAt = OffsetDateTime.now();
        user.persist();
        return Response.ok(new UserResponse(user)).build();
    }

    @DELETE
    @Path("/{id}")
    @Transactional
    public Response deleteUser(@PathParam("id") UUID id, @QueryParam("hard") @DefaultValue("false") boolean hard) {
        User user = User.findById(id);
        if (user == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        
        if (hard) {
            // Hard delete
            user.delete();
        } else {
            // Logical delete
            user.status = "WITHDRAWN";
            user.updatedAt = OffsetDateTime.now();
            user.persist();
        }
        
        return Response.noContent().build();
    }

    public static class UpdatePasswordRequest {
        public String password;
    }

    @PUT
    @Path("/{id}/password")
    @Transactional
    public Response updatePassword(@PathParam("id") UUID id, UpdatePasswordRequest request) {
        User user = User.findById(id);
        if (user == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        if (request.password == null || request.password.trim().isEmpty()) {
            return Response.status(Response.Status.BAD_REQUEST).entity("Password is required").build();
        }

        user.passwordHash = Argon2idHasher.hash(request.password);
        user.updatedAt = OffsetDateTime.now();
        user.persist();
        return Response.ok(new UserResponse(user)).build();
    }
}
