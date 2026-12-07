package com.wealthrankings;

import com.google.gson.Gson;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.sql.SQLException;

public final class BillionaireApiServlet extends HttpServlet {
    private static final Gson GSON = new Gson();
    private final BillionaireService service;

    public BillionaireApiServlet(BillionaireService service) {
        this.service = service;
    }

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) throws IOException {
        try {
            writeJson(response, HttpServletResponse.SC_OK, service.getRanking());
        } catch (IOException exception) {
            getServletContext().log("Live ranking provider request failed.", exception);
            writeError(response, HttpServletResponse.SC_SERVICE_UNAVAILABLE,
                    "Live ranking data is currently unavailable. Please try again later.");
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            writeError(response, HttpServletResponse.SC_SERVICE_UNAVAILABLE,
                    "The live ranking request was interrupted. Please try again.");
        } catch (SQLException exception) {
            getServletContext().log("Failed to load local ranking changes.", exception);
            writeError(response, HttpServletResponse.SC_INTERNAL_SERVER_ERROR,
                    "Unable to load administrator changes.");
        }
    }

    private static void writeError(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setCharacterEncoding("UTF-8");
        response.setContentType("application/json");
        response.setHeader("Cache-Control", "no-store");
        response.getWriter().write(GSON.toJson(new ErrorResponse(message)));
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
