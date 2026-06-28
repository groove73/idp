package com.csr.idp.auth.resource;

import com.csr.idp.auth.model.OAuthClient;
import com.csr.idp.auth.model.User;
import com.csr.idp.auth.service.AuthCodeStore;
import com.csr.idp.auth.service.SsoSessionManager;
import com.csr.idp.auth.util.Argon2idHasher;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.*;
import java.net.URI;
import java.util.Arrays;

@Path("/authorize")
public class AuthorizationResource {

    @Inject
    AuthCodeStore authCodeStore;

    @Inject
    SsoSessionManager ssoSessionManager;

    @GET
    @Produces(MediaType.TEXT_HTML)
    @Transactional
    public Response authorize(
            @QueryParam("client_id") String clientId,
            @QueryParam("redirect_uri") String redirectUri,
            @QueryParam("scope") String scope,
            @QueryParam("state") String state,
            @QueryParam("code_challenge") String codeChallenge,
            @QueryParam("code_challenge_method") String codeChallengeMethod,
            @Context HttpHeaders headers) {

        // Validate client
        OAuthClient client = OAuthClient.findById(clientId);
        if (client == null) {
            return Response.status(Response.Status.BAD_REQUEST).entity("Invalid client_id").build();
        }

        // Validate redirect URI
        boolean validRedirect = Arrays.asList(client.redirectUris).contains(redirectUri);
        if (!validRedirect) {
            return Response.status(Response.Status.BAD_REQUEST).entity("Invalid redirect_uri").build();
        }

        // Check central SSO session
        Cookie sessionCookie = headers.getCookies().get("__Host-IdP-Session");
        String userId = ssoSessionManager.getUserIdFromSession(sessionCookie != null ? sessionCookie.getValue() : null);

        if (userId != null) {
            // Already logged in, issue code and redirect
            String code = authCodeStore.generateAndSaveCode(userId, clientId, redirectUri, codeChallenge);
            return redirectToClient(redirectUri, code, state);
        }

        // Not logged in, render premium glassmorphic login page
        String html = renderLoginPage(clientId, redirectUri, scope, state, codeChallenge, null);
        return Response.ok(html).build();
    }

    @POST
    @Consumes(MediaType.APPLICATION_FORM_URLENCODED)
    @Produces(MediaType.TEXT_HTML)
    @Transactional
    public Response handleLogin(
            @FormParam("email") String email,
            @FormParam("password") String password,
            @FormParam("client_id") String clientId,
            @FormParam("redirect_uri") String redirectUri,
            @FormParam("scope") String scope,
            @FormParam("state") String state,
            @FormParam("code_challenge") String codeChallenge) {

        // Validate client and redirect URI
        OAuthClient client = OAuthClient.findById(clientId);
        if (client == null || !Arrays.asList(client.redirectUris).contains(redirectUri)) {
            return Response.status(Response.Status.BAD_REQUEST).entity("Invalid request").build();
        }

        // Find user and verify password using Argon2id hash comparison
        User user = User.findByEmail(email);
        if (user == null || !Argon2idHasher.verify(password, user.passwordHash)) {
            // Re-render page with error
            String html = renderLoginPage(clientId, redirectUri, scope, state, codeChallenge, "Invalid email or password");
            return Response.status(Response.Status.UNAUTHORIZED).entity(html).build();
        }

        // Create central session
        String sessionId = ssoSessionManager.createSession(user.userId.toString());
        NewCookie cookie = new NewCookie.Builder("__Host-IdP-Session")
                .value(sessionId)
                .path("/")
                .secure(true)
                .httpOnly(true)
                .maxAge(86400)
                .build();

        // Issue auth code and redirect
        String code = authCodeStore.generateAndSaveCode(user.userId.toString(), clientId, redirectUri, codeChallenge);
        return Response.seeOther(URI.create(redirectUri + "?code=" + code + "&state=" + state))
                .cookie(cookie)
                .build();
    }

    private Response redirectToClient(String redirectUri, String code, String state) {
        String target = redirectUri + "?code=" + code;
        if (state != null) {
            target += "&state=" + state;
        }
        return Response.seeOther(URI.create(target)).build();
    }

    private String renderLoginPage(String clientId, String redirectUri, String scope, String state, String codeChallenge, String error) {
        String errorBlock = "";
        if (error != null) {
            errorBlock = "<div class='error-msg'>" + error + "</div>";
        }

        return "<!DOCTYPE html>\n" +
                "<html lang=\"ko\">\n" +
                "<head>\n" +
                "    <meta charset=\"UTF-8\">\n" +
                "    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n" +
                "    <title>CSR Identity Provider</title>\n" +
                "    <link href=\"https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600;800&display=swap\" rel=\"stylesheet\">\n" +
                "    <style>\n" +
                "        :root {\n" +
                "            --bg-color: #0b0f19;\n" +
                "            --glass-bg: rgba(255, 255, 255, 0.03);\n" +
                "            --glass-border: rgba(255, 255, 255, 0.08);\n" +
                "            --primary: #4f46e5;\n" +
                "            --primary-glow: rgba(79, 70, 229, 0.4);\n" +
                "            --text-color: #f3f4f6;\n" +
                "            --text-muted: #9ca3af;\n" +
                "        }\n" +
                "        * {\n" +
                "            box-sizing: border-box;\n" +
                "            margin: 0;\n" +
                "            padding: 0;\n" +
                "            font-family: 'Outfit', sans-serif;\n" +
                "        }\n" +
                "        body {\n" +
                "            background-color: var(--bg-color);\n" +
                "            color: var(--text-color);\n" +
                "            height: 100vh;\n" +
                "            display: flex;\n" +
                "            align-items: center;\n" +
                "            justify-content: center;\n" +
                "            overflow: hidden;\n" +
                "            position: relative;\n" +
                "        }\n" +
                "        /* Glow Elements */\n" +
                "        body::before, body::after {\n" +
                "            content: '';\n" +
                "            position: absolute;\n" +
                "            width: 300px;\n" +
                "            height: 300px;\n" +
                "            border-radius: 50%;\n" +
                "            filter: blur(150px);\n" +
                "            z-index: 0;\n" +
                "        }\n" +
                "        body::before {\n" +
                "            background: #818cf8;\n" +
                "            top: 15%;\n" +
                "            left: 20%;\n" +
                "            opacity: 0.15;\n" +
                "        }\n" +
                "        body::after {\n" +
                "            background: var(--primary);\n" +
                "            bottom: 15%;\n" +
                "            right: 20%;\n" +
                "            opacity: 0.15;\n" +
                "        }\n" +
                "        .container {\n" +
                "            position: relative;\n" +
                "            z-index: 10;\n" +
                "            width: 100%;\n" +
                "            max-width: 420px;\n" +
                "            padding: 40px;\n" +
                "            background: var(--glass-bg);\n" +
                "            border: 1px solid var(--glass-border);\n" +
                "            border-radius: 24px;\n" +
                "            backdrop-filter: blur(20px);\n" +
                "            box-shadow: 0 20px 50px rgba(0, 0, 0, 0.3);\n" +
                "            text-align: center;\n" +
                "            animation: fadeIn 0.8s ease-out;\n" +
                "        }\n" +
                "        @keyframes fadeIn {\n" +
                "            from { opacity: 0; transform: translateY(20px); }\n" +
                "            to { opacity: 1; transform: translateY(0); }\n" +
                "        }\n" +
                "        .logo {\n" +
                "            font-size: 28px;\n" +
                "            font-weight: 800;\n" +
                "            letter-spacing: 1px;\n" +
                "            background: linear-gradient(to right, #a5b4fc, #6366f1);\n" +
                "            -webkit-background-clip: text;\n" +
                "            -webkit-text-fill-color: transparent;\n" +
                "            margin-bottom: 8px;\n" +
                "        }\n" +
                "        .subtitle {\n" +
                "            font-size: 14px;\n" +
                "            color: var(--text-muted);\n" +
                "            margin-bottom: 30px;\n" +
                "        }\n" +
                "        .form-group {\n" +
                "            margin-bottom: 20px;\n" +
                "            text-align: left;\n" +
                "        }\n" +
                "        label {\n" +
                "            display: block;\n" +
                "            font-size: 12px;\n" +
                "            font-weight: 600;\n" +
                "            text-transform: uppercase;\n" +
                "            margin-bottom: 6px;\n" +
                "            color: var(--text-muted);\n" +
                "            letter-spacing: 0.5px;\n" +
                "        }\n" +
                "        input[type=\"email\"], input[type=\"password\"] {\n" +
                "            width: 100%;\n" +
                "            padding: 14px 16px;\n" +
                "            border-radius: 12px;\n" +
                "            background: rgba(255, 255, 255, 0.02);\n" +
                "            border: 1px solid var(--glass-border);\n" +
                "            color: var(--text-color);\n" +
                "            font-size: 15px;\n" +
                "            outline: none;\n" +
                "            transition: all 0.3s;\n" +
                "        }\n" +
                "        input:focus {\n" +
                "            border-color: #6366f1;\n" +
                "            box-shadow: 0 0 10px var(--primary-glow);\n" +
                "            background: rgba(255, 255, 255, 0.05);\n" +
                "        }\n" +
                "        .btn-submit {\n" +
                "            width: 100%;\n" +
                "            padding: 14px;\n" +
                "            border-radius: 12px;\n" +
                "            background: linear-gradient(135deg, #6366f1, #4f46e5);\n" +
                "            color: white;\n" +
                "            font-size: 16px;\n" +
                "            font-weight: 600;\n" +
                "            border: none;\n" +
                "            cursor: pointer;\n" +
                "            transition: all 0.3s;\n" +
                "            margin-top: 10px;\n" +
                "            box-shadow: 0 4px 15px var(--primary-glow);\n" +
                "        }\n" +
                "        .btn-submit:hover {\n" +
                "            transform: translateY(-2px);\n" +
                "            box-shadow: 0 6px 20px rgba(79, 70, 229, 0.6);\n" +
                "        }\n" +
                "        .error-msg {\n" +
                "            background: rgba(239, 68, 68, 0.1);\n" +
                "            border: 1px solid rgba(239, 68, 68, 0.2);\n" +
                "            color: #f87171;\n" +
                "            padding: 10px;\n" +
                "            border-radius: 8px;\n" +
                "            font-size: 13px;\n" +
                "            margin-bottom: 20px;\n" +
                "        }\n" +
                "    </style>\n" +
                "</head>\n" +
                "<body>\n" +
                "    <div class=\"container\">\n" +
                "        <div class=\"logo\">CSR IDP</div>\n" +
                "        <div class=\"subtitle\">Sign in to continue to client application</div>\n" +
                "        " + errorBlock + "\n" +
                "        <form action=\"/authorize\" method=\"POST\">\n" +
                "            <input type=\"hidden\" name=\"client_id\" value=\"" + clientId + "\">\n" +
                "            <input type=\"hidden\" name=\"redirect_uri\" value=\"" + redirectUri + "\">\n" +
                "            <input type=\"hidden\" name=\"scope\" value=\"" + scope + "\">\n" +
                "            <input type=\"hidden\" name=\"state\" value=\"" + state + "\">\n" +
                "            <input type=\"hidden\" name=\"code_challenge\" value=\"" + codeChallenge + "\">\n" +
                "            <div class=\"form-group\">\n" +
                "                <label for=\"email\">Email</label>\n" +
                "                <input type=\"email\" id=\"email\" name=\"email\" required placeholder=\"yourname@domain.com\">\n" +
                "            </div>\n" +
                "            <div class=\"form-group\">\n" +
                "                <label for=\"password\">Password</label>\n" +
                "                <input type=\"password\" id=\"password\" name=\"password\" required placeholder=\"••••••••\">\n" +
                "            </div>\n" +
                "            <button type=\"submit\" class=\"btn-submit\">Sign In</button>\n" +
                "        </form>\n" +
                "    </div>\n" +
                "</body>\n" +
                "</html>";
    }
}
