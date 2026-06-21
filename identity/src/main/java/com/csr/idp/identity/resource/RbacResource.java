package com.csr.idp.identity.resource;

import com.csr.idp.identity.model.Role;
import com.csr.idp.identity.model.UserAttribute;
import com.csr.idp.identity.model.UserRole;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.*;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Path("/rbac")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class RbacResource {

    public static class CreateRoleRequest {
        public String name;
        public String description;
    }

    public static class AssignRoleRequest {
        public String roleName;
    }

    public static class AttributeRequest {
        public String key;
        public String value;
    }

    @POST
    @Path("/roles")
    @Transactional
    public Response createRole(CreateRoleRequest request) {
        if (request.name == null || request.name.isBlank()) {
            return Response.status(Response.Status.BAD_REQUEST).entity("Role name is required").build();
        }

        Role existing = Role.findByName(request.name);
        if (existing != null) {
            return Response.status(Response.Status.CONFLICT).entity("Role already exists").build();
        }

        Role role = new Role();
        role.name = request.name;
        role.description = request.description;
        role.persist();

        return Response.status(Response.Status.CREATED).entity(role).build();
    }

    @GET
    @Path("/roles")
    public List<Role> listRoles() {
        return Role.listAll();
    }

    @POST
    @Path("/users/{userId}/roles")
    @Transactional
    public Response assignRole(@PathParam("userId") UUID userId, AssignRoleRequest request) {
        if (request.roleName == null) {
            return Response.status(Response.Status.BAD_REQUEST).entity("Role name is required").build();
        }

        Role role = Role.findByName(request.roleName);
        if (role == null) {
            return Response.status(Response.Status.NOT_FOUND).entity("Role not found").build();
        }

        List<UserRole> existing = UserRole.find("userId = ?1 and roleName = ?2", userId, request.roleName).list();
        if (!existing.isEmpty()) {
            return Response.status(Response.Status.CONFLICT).entity("Role already assigned").build();
        }

        UserRole userRole = new UserRole();
        userRole.userId = userId;
        userRole.roleName = request.roleName;
        userRole.persist();

        return Response.status(Response.Status.CREATED).entity(userRole).build();
    }

    @DELETE
    @Path("/users/{userId}/roles/{roleName}")
    @Transactional
    public Response removeRole(@PathParam("userId") UUID userId, @PathParam("roleName") String roleName) {
        long deleted = UserRole.delete("userId = ?1 and roleName = ?2", userId, roleName);
        if (deleted == 0) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        return Response.noContent().build();
    }

    @GET
    @Path("/users/{userId}/roles")
    public List<String> getUserRoles(@PathParam("userId") UUID userId) {
        List<UserRole> userRoles = UserRole.findByUserId(userId);
        return userRoles.stream().map(ur -> ur.roleName).collect(Collectors.toList());
    }

    @POST
    @Path("/users/{userId}/attributes")
    @Transactional
    public Response setAttribute(@PathParam("userId") UUID userId, AttributeRequest request) {
        if (request.key == null || request.value == null) {
            return Response.status(Response.Status.BAD_REQUEST).entity("Key and value are required").build();
        }

        UserAttribute attribute = UserAttribute.findByKey(userId, request.key);
        if (attribute == null) {
            attribute = new UserAttribute();
            attribute.userId = userId;
            attribute.attrKey = request.key;
        }
        attribute.attrValue = request.value;
        attribute.persist();

        return Response.ok(attribute).build();
    }

    @GET
    @Path("/users/{userId}/attributes")
    public List<UserAttribute> getUserAttributes(@PathParam("userId") UUID userId) {
        return UserAttribute.findByUserId(userId);
    }

    @GET
    @Path("/users/{userId}/check-permission")
    public Response checkPermission(
            @PathParam("userId") UUID userId,
            @QueryParam("role") String role,
            @QueryParam("attrKey") String attrKey,
            @QueryParam("attrValue") String attrValue) {

        boolean allowed = false;

        // RBAC check
        if (role != null) {
            List<UserRole> userRoles = UserRole.findByUserId(userId);
            allowed = userRoles.stream().anyMatch(ur -> ur.roleName.equalsIgnoreCase(role));
        }

        // ABAC check (combines with AND if both are provided)
        if (attrKey != null && attrValue != null) {
            UserAttribute attribute = UserAttribute.findByKey(userId, attrKey);
            boolean abacMatch = attribute != null && attribute.attrValue.equalsIgnoreCase(attrValue);
            if (role != null) {
                allowed = allowed && abacMatch;
            } else {
                allowed = abacMatch;
            }
        }

        return Response.ok(new PermissionCheckResponse(allowed)).build();
    }

    public static class PermissionCheckResponse {
        public boolean allowed;
        public PermissionCheckResponse(boolean allowed) {
            this.allowed = allowed;
        }
    }
}
