package com.csr.idp.auth.resource;

import com.csr.idp.auth.service.SsoSessionManager;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.*;
import java.net.URI;

@Path("/logout")
public class LogoutResource {

    @Inject
    SsoSessionManager ssoSessionManager;

    @GET
    public Response logout(
            @QueryParam("redirect_uri") String redirectUri,
            @Context HttpHeaders headers) {
        
        Cookie sessionCookie = headers.getCookies().get("__Host-IdP-Session");
        if (sessionCookie != null) {
            ssoSessionManager.invalidateSession(sessionCookie.getValue());
        }

        // Clear the Host-IdP-Session cookie
        NewCookie clearCookie = new NewCookie.Builder("__Host-IdP-Session")
                .value("")
                .path("/")
                .secure(true)
                .httpOnly(true)
                .maxAge(0) // immediately expired
                .build();

        String target = redirectUri != null && !redirectUri.isEmpty() ? redirectUri : "/simulation";
        
        return Response.seeOther(URI.create(target))
                .cookie(clearCookie)
                .build();
    }
}
