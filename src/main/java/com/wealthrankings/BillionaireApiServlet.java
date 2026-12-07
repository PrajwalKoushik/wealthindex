package com.wealthrankings;

import com.google.gson.Gson;
import com.google.gson.JsonParseException;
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

    @Override
    protected void doPost(HttpServletRequest request, HttpServletResponse response) throws IOException {
        if (request.getPathInfo() != null) {
            writeError(response, HttpServletResponse.SC_NOT_FOUND, "Endpoint not found.");
            return;
        }
        Input input = readInput(request, response);
        if (input == null) {
            return;
        }
        try {
            Billionaire saved = service.createLocal(input.name(), input.netWorth(), input.country(),
                    input.industry(), input.company());
            writeJson(response, HttpServletResponse.SC_CREATED, saved);
        } catch (SQLException exception) {
            getServletContext().log("Failed to create a local ranking entry.", exception);
            writeError(response, HttpServletResponse.SC_INTERNAL_SERVER_ERROR, "Unable to save this entry.");
        }
    }

    @Override
    protected void doPut(HttpServletRequest request, HttpServletResponse response) throws IOException {
        String id = pathId(request, response);
        if (id == null) {
            return;
        }
        Input input = readInput(request, response);
        if (input == null) {
            return;
        }
        try {
            Billionaire saved = service.update(id, input.name(), input.netWorth(), input.country(),
                    input.industry(), input.company());
            if (saved == null) {
                writeError(response, HttpServletResponse.SC_NOT_FOUND, "Entry not found.");
                return;
            }
            writeJson(response, HttpServletResponse.SC_OK, saved);
        } catch (IOException exception) {
            getServletContext().log("Live ranking provider request failed during update.", exception);
            writeError(response, HttpServletResponse.SC_SERVICE_UNAVAILABLE,
                    "Live ranking data is currently unavailable. Please try again later.");
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            writeError(response, HttpServletResponse.SC_SERVICE_UNAVAILABLE,
                    "The live ranking request was interrupted. Please try again.");
        } catch (SQLException exception) {
            getServletContext().log("Failed to update a ranking entry.", exception);
            writeError(response, HttpServletResponse.SC_INTERNAL_SERVER_ERROR, "Unable to save this entry.");
        }
    }

    @Override
    protected void doDelete(HttpServletRequest request, HttpServletResponse response) throws IOException {
        String id = pathId(request, response);
        if (id == null) {
            return;
        }
        try {
            if (service.delete(id)) {
                response.setStatus(HttpServletResponse.SC_NO_CONTENT);
            } else {
                writeError(response, HttpServletResponse.SC_NOT_FOUND, "Entry not found.");
            }
        } catch (IOException exception) {
            getServletContext().log("Live ranking provider request failed during delete.", exception);
            writeError(response, HttpServletResponse.SC_SERVICE_UNAVAILABLE,
                    "Live ranking data is currently unavailable. Please try again later.");
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            writeError(response, HttpServletResponse.SC_SERVICE_UNAVAILABLE,
                    "The live ranking request was interrupted. Please try again.");
        } catch (SQLException exception) {
            getServletContext().log("Failed to delete a ranking entry.", exception);
            writeError(response, HttpServletResponse.SC_INTERNAL_SERVER_ERROR, "Unable to delete this entry.");
        }
    }

    private static Input readInput(HttpServletRequest request, HttpServletResponse response) throws IOException {
        request.setCharacterEncoding("UTF-8");
        try {
            Input input = GSON.fromJson(request.getReader(), Input.class);
            if (input == null || input.name() == null || input.name().isBlank()
                    || input.name().trim().length() > 120
                    || !Double.isFinite(input.netWorth()) || input.netWorth() <= 0 || input.netWorth() > 1_000_000
                    || !validField(input.country()) || !validField(input.industry()) || !validField(input.company())) {
                writeError(response, HttpServletResponse.SC_BAD_REQUEST,
                        "Enter a name, a valid net worth, and text fields no longer than 120 characters.");
                return null;
            }
            return new Input(
                    input.name().trim(),
                    input.netWorth(),
                    clean(input.country()),
                    clean(input.industry()),
                    clean(input.company())
            );
        } catch (JsonParseException exception) {
            writeError(response, HttpServletResponse.SC_BAD_REQUEST, "Request body must be valid JSON.");
            return null;
        }
    }

    private static String pathId(HttpServletRequest request, HttpServletResponse response) throws IOException {
        String path = request.getPathInfo();
        if (path == null || !path.matches("/[fl]-[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")) {
            writeError(response, HttpServletResponse.SC_BAD_REQUEST, "A valid entry ID is required.");
            return null;
        }
        return path.substring(1);
    }

    private static boolean validField(String value) {
        return value == null || value.length() <= 120;
    }

    private static String clean(String value) {
        return value == null ? "" : value.trim();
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

    private record Input(String name, double netWorth, String country, String industry, String company) {
    }

    private record ErrorResponse(String error) {
    }
}
