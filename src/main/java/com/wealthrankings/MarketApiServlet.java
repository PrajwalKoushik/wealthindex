package com.wealthrankings;

import com.google.gson.Gson;
import com.google.gson.JsonElement;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;

public final class MarketApiServlet extends HttpServlet {
    private static final Gson GSON = new Gson();
    private final FmpMarketClient client;

    public MarketApiServlet(FmpMarketClient client) {
        this.client = client;
    }

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) throws IOException {
        String path = request.getPathInfo();
        String symbol = request.getParameter("symbol");
        try {
            JsonElement result;
            switch (path == null ? "" : path) {
                case "/search" -> {
                    String query = request.getParameter("query");
                    if (query == null || query.isBlank() || query.trim().length() > 100) {
                        writeError(response, HttpServletResponse.SC_BAD_REQUEST,
                                "Enter a company name or ticker up to 100 characters.");
                        return;
                    }
                    result = client.search(query.trim());
                }
                case "/quote" -> result = client.quote(validSymbol(symbol));
                case "/profile" -> result = client.profile(validSymbol(symbol));
                case "/financials" -> result = client.financials(validSymbol(symbol));
                case "/history" -> result = client.history(validSymbol(symbol));
                case "/news" -> result = client.news(validSymbol(symbol));
                default -> {
                    writeError(response, HttpServletResponse.SC_NOT_FOUND, "Market data endpoint not found.");
                    return;
                }
            }
            writeJson(response, HttpServletResponse.SC_OK, result);
        } catch (InvalidMarketRequest exception) {
            writeError(response, HttpServletResponse.SC_BAD_REQUEST, exception.getMessage());
        } catch (FmpMarketClient.MarketDataException exception) {
            getServletContext().log("FMP market request failed: " + exception.getMessage());
            writeError(response, exception.statusCode(), exception.getMessage());
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            writeError(response, HttpServletResponse.SC_SERVICE_UNAVAILABLE,
                    "The FMP market data request was interrupted. Please try again.");
        } catch (IOException exception) {
            getServletContext().log("FMP market request failed: " + exception.getMessage());
            writeError(response, HttpServletResponse.SC_BAD_GATEWAY,
                    "FMP market data is temporarily unavailable. Please try again later.");
        }
    }

    private static String validSymbol(String symbol) {
        if (symbol == null || !symbol.matches("[A-Za-z0-9.^=-]{1,20}")) {
            throw new InvalidMarketRequest("A valid stock ticker is required.");
        }
        return symbol;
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

    private static final class InvalidMarketRequest extends RuntimeException {
        private InvalidMarketRequest(String message) {
            super(message);
        }
    }
}
