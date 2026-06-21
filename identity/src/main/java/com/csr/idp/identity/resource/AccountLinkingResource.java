package com.csr.idp.identity.resource;

import com.csr.idp.identity.model.SocialAccount;
import com.csr.idp.identity.model.User;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.*;
import java.util.List;
import java.util.UUID;

@Path("/social")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class AccountLinkingResource {

    public static class LinkAccountRequest {
        public UUID userId;
        public String provider;
        public String providerUserId;
    }

    public static class SocialLoginRequest {
        public String provider;
        public String providerUserId;
        public String email; // optional, for automatic linking or registration
    }

    @POST
    @Path("/link")
    @Transactional
    public Response linkAccount(LinkAccountRequest request) {
        if (request.userId == null || request.provider == null || request.providerUserId == null) {
            return Response.status(Response.Status.BAD_REQUEST)
                    .entity("userId, provider, and providerUserId are required").build();
        }

        User user = User.findById(request.userId);
        if (user == null) {
            return Response.status(Response.Status.NOT_FOUND).entity("User not found").build();
        }

        SocialAccount existing = SocialAccount.findByProvider(request.provider, request.providerUserId);
        if (existing != null) {
            return Response.status(Response.Status.CONFLICT).entity("Social account already linked to a user").build();
        }

        SocialAccount socialAccount = new SocialAccount();
        socialAccount.userId = request.userId;
        socialAccount.provider = request.provider;
        socialAccount.providerUserId = request.providerUserId;
        socialAccount.persist();

        return Response.status(Response.Status.CREATED).entity(socialAccount).build();
    }

    @GET
    @Path("/users/{userId}")
    public List<SocialAccount> getLinkedAccounts(@PathParam("userId") UUID userId) {
        return SocialAccount.findByUserId(userId);
    }

    @POST
    @Path("/login")
    @Transactional
    public Response socialLogin(SocialLoginRequest request) {
        if (request.provider == null || request.providerUserId == null) {
            return Response.status(Response.Status.BAD_REQUEST)
                    .entity("provider and providerUserId are required").build();
        }

        SocialAccount socialAccount = SocialAccount.findByProvider(request.provider, request.providerUserId);
        if (socialAccount != null) {
            User user = User.findById(socialAccount.userId);
            if (user != null) {
                return Response.ok(new UserProfileResource.UserResponse(user)).build();
            }
        }

        // If user is not linked, but email is provided, we can look up/link user
        if (request.email != null) {
            User user = User.findByEmail(request.email);
            if (user != null) {
                // Link account automatically
                SocialAccount link = new SocialAccount();
                link.userId = user.userId;
                link.provider = request.provider;
                link.providerUserId = request.providerUserId;
                link.persist();
                return Response.ok(new UserProfileResource.UserResponse(user)).build();
            }
        }

        return Response.status(Response.Status.UNAUTHORIZED).entity("Linked user account not found").build();
    }
}
