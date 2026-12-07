package com.wealthrankings;

import com.google.gson.Gson;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;

public final class ProfileApiServlet extends HttpServlet {
    private static final Gson GSON = new Gson();
    private final PublicProfileClient profileClient;

    public ProfileApiServlet(PublicProfileClient profileClient) {
        this.profileClient = profileClient;
    }

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) throws IOException {
        String name = request.getParameter("name");
        String includeAgeValue = request.getParameter("includeAge");
        if (name == null || name.isBlank() || name.trim().length() > 120) {
            writeError(response, HttpServletResponse.SC_BAD_REQUEST,
                    "A valid profile or wealth-source label is required.");
            return;
        }
        if (includeAgeValue != null
                && !"true".equalsIgnoreCase(includeAgeValue)
                && !"false".equalsIgnoreCase(includeAgeValue)) {
            writeError(response, HttpServletResponse.SC_BAD_REQUEST, "includeAge must be true or false.");
            return;
        }

        try {
            boolean includeAge = includeAgeValue == null || Boolean.parseBoolean(includeAgeValue);
            PublicProfileClient.ProfileResult result = profileClient.fetch(name.trim(), includeAge);
            if (!result.ageWarning().isBlank()) {
                getServletContext().log("Wikidata age lookup failed for " + name + ": " + result.ageWarning());
            }
            writeJson(response, HttpServletResponse.SC_OK, result.profile());
        } catch (PublicProfileClient.ProfileNotFoundException exception) {
            writeError(response, HttpServletResponse.SC_NOT_FOUND, exception.getMessage());
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            writeError(response, HttpServletResponse.SC_SERVICE_UNAVAILABLE,
                    "The profile lookup was interrupted. Please try again.");
        } catch (IOException exception) {
            getServletContext().log("Public profile provider request failed.", exception);
            writeError(response, HttpServletResponse.SC_SERVICE_UNAVAILABLE,
                    "Profile details are currently unavailable. Please try again later.");
        }
    }

    private static void writeError(HttpServletResponse response, int status, String message) throws IOException {
        writeJson(response, status, new ErrorResponse(message));
    }

    private static void writeJson(HttpServletResponse response, int status, Object body) throws IOException {
        response.setStatus(status);
        response.setCharacterEncoding("UTF-8");
        response.setContentType("application/json");
        response.setHeader("Cache-Control", "no-store");
        response.getWriter().write(GSON.toJson(body));
    }

    private record ErrorResponse(String error) {
    }
}
