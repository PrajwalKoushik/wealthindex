package com.wealthrankings;

import com.google.gson.Gson;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

public final class AdminAuthServlet extends HttpServlet {
    private static final Gson GSON = new Gson();
    private static final SecureRandom RANDOM = new SecureRandom();
    private final String username = System.getenv().getOrDefault("ADMIN_USERNAME", "admin");
    private final String password = System.getenv("ADMIN_PASSWORD");

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) throws IOException {
        if (!"/status".equals(request.getPathInfo())) {
            AdminAuthFilter.writeError(response, HttpServletResponse.SC_NOT_FOUND, "Endpoint not found.");
            return;
        }
        boolean authenticated = AdminAuthFilter.isAuthenticated(request);
        HttpSession session = request.getSession(false);
        String token = authenticated ? (String) session.getAttribute("wealth-csrf") : null;
        writeJson(response, HttpServletResponse.SC_OK,
                new AuthStatus(isConfigured(), authenticated, token));
    }

    @Override
    protected void doPost(HttpServletRequest request, HttpServletResponse response) throws IOException {
        request.setCharacterEncoding("UTF-8");
        if ("/login".equals(request.getPathInfo())) {
            login(request, response);
        } else if ("/logout".equals(request.getPathInfo())) {
            logout(request, response);
        } else {
            AdminAuthFilter.writeError(response, HttpServletResponse.SC_NOT_FOUND, "Endpoint not found.");
        }
    }

    private void login(HttpServletRequest request, HttpServletResponse response) throws IOException {
        if (!isConfigured()) {
            AdminAuthFilter.writeError(response, HttpServletResponse.SC_SERVICE_UNAVAILABLE,
                    "Admin access is not configured. Set ADMIN_PASSWORD and restart the application.");
            return;
        }
        String suppliedUsername = request.getParameter("username");
        String suppliedPassword = request.getParameter("password");
        if (!matches(username, suppliedUsername) || !matches(password, suppliedPassword)) {
            AdminAuthFilter.writeError(response, HttpServletResponse.SC_UNAUTHORIZED,
                    "The username or password is incorrect.");
            return;
        }

        HttpSession previous = request.getSession(false);
        if (previous != null) {
            previous.invalidate();
        }
        HttpSession session = request.getSession(true);
        request.changeSessionId();
        session.setAttribute("wealth-admin", Boolean.TRUE);
        byte[] tokenBytes = new byte[32];
        RANDOM.nextBytes(tokenBytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(tokenBytes);
        session.setAttribute("wealth-csrf", token);
        writeJson(response, HttpServletResponse.SC_OK, new AuthStatus(true, true, token));
    }

    private void logout(HttpServletRequest request, HttpServletResponse response) throws IOException {
        if (!AdminAuthFilter.isAuthenticated(request)) {
            AdminAuthFilter.writeError(response, HttpServletResponse.SC_UNAUTHORIZED,
                    "Administrator login is required.");
            return;
        }
        if (!AdminAuthFilter.hasValidCsrfToken(request)) {
            AdminAuthFilter.writeError(response, HttpServletResponse.SC_FORBIDDEN, "A valid CSRF token is required.");
            return;
        }
        request.getSession(false).invalidate();
        writeJson(response, HttpServletResponse.SC_OK, new AuthStatus(isConfigured(), false, null));
    }

    private boolean isConfigured() {
        return password != null && !password.isBlank();
    }

    private static boolean matches(String expected, String supplied) {
        return supplied != null && MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                supplied.getBytes(StandardCharsets.UTF_8)
        );
    }

    private static void writeJson(HttpServletResponse response, int status, Object body) throws IOException {
        response.setStatus(status);
        response.setCharacterEncoding("UTF-8");
        response.setContentType("application/json");
        response.setHeader("Cache-Control", "no-store");
        response.getWriter().write(GSON.toJson(body));
    }

    private record AuthStatus(boolean configured, boolean authenticated, String csrfToken) {
    }
}
