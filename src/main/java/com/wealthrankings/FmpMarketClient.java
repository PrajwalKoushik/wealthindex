package com.wealthrankings;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;

public final class FmpMarketClient {
    private static final String BASE_URL = "https://financialmodelingprep.com/stable/";
    private final String apiKey;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    public FmpMarketClient() {
        this(System.getenv("FMP_API_KEY"));
    }

    FmpMarketClient(String apiKey) {
        this.apiKey = apiKey == null ? "" : apiKey.trim();
    }

    public JsonElement search(String query) throws IOException, InterruptedException {
        return request("search-symbol", "query=" + encode(query) + "&limit=8");
    }

    public JsonElement quote(String symbol) throws IOException, InterruptedException {
        return request("quote", "symbol=" + encode(symbol));
    }

    public JsonElement profile(String symbol) throws IOException, InterruptedException {
        return request("profile", "symbol=" + encode(symbol));
    }

    public JsonElement financials(String symbol) throws IOException, InterruptedException {
        return request("income-statement", "symbol=" + encode(symbol) + "&limit=1");
    }

    public JsonElement history(String symbol) throws IOException, InterruptedException {
        LocalDate today = LocalDate.now();
        return request("historical-price-eod/full", "symbol=" + encode(symbol)
                + "&from=" + today.minusYears(1) + "&to=" + today);
    }

    public JsonElement news(String symbol) throws IOException, InterruptedException {
        return request("news/stock-latest", "symbols=" + encode(symbol) + "&limit=5");
    }

    private JsonElement request(String endpoint, String parameters) throws IOException, InterruptedException {
        if (apiKey.isBlank()) {
            throw new MarketDataException(503,
                    "FMP_API_KEY is not configured. Set it in the server environment and restart the app.");
        }

        URI uri = URI.create(BASE_URL + endpoint + "?" + parameters + "&apikey=" + encode(apiKey));
        HttpRequest request = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(12))
                .header("Accept", "application/json")
                .header("User-Agent", "WealthIndex/1.0 (market data)")
                .GET()
                .build();
        HttpResponse<String> response;
        try {
            response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (IOException exception) {
            throw new IOException("Unable to reach FMP for the " + endpoint + " endpoint.", exception);
        }
        if (response.statusCode() != 200) {
            int status = response.statusCode();
            String message = switch (status) {
                case 401 -> "FMP rejected the API key (HTTP 401). Check that FMP_API_KEY is valid.";
                case 402, 403 -> "FMP denied the " + endpoint + " endpoint (HTTP " + status
                        + "). Check your plan and endpoint access.";
                case 429 -> "FMP rate limit reached. Try again later.";
                default -> "FMP returned HTTP " + status + " for the " + endpoint + " endpoint.";
            };
            throw new MarketDataException(status, message);
        }
        try {
            JsonElement payload = JsonParser.parseString(response.body());
            if (payload.isJsonObject()) {
                JsonObject object = payload.getAsJsonObject();
                if (object.has("Error Message") || object.has("error")) {
                    throw new MarketDataException(502,
                            "FMP returned an error for the " + endpoint + " endpoint.");
                }
            }
            return payload;
        } catch (JsonParseException exception) {
            throw new IOException("FMP returned an unreadable response for the " + endpoint + " endpoint.");
        }
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    public static final class MarketDataException extends IOException {
        private final int statusCode;

        public MarketDataException(int statusCode, String message) {
            super(message);
            this.statusCode = statusCode;
        }

        public int statusCode() {
            return statusCode;
        }
    }
}
