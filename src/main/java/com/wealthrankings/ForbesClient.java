package com.wealthrankings;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

public final class ForbesClient {
    private static final URI ENDPOINT = URI.create(
            "https://www.forbes.com/forbesapi/person/rtb/0/position/true.json"
                    + "?fields=rank,personName,finalWorth,finalWorthBillions,countryOfCitizenship,source,industries"
    );
    private static final Duration CACHE_DURATION = Duration.ofMinutes(5);

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(8))
            .build();
    private Snapshot cachedSnapshot;
    private Instant cacheExpiresAt = Instant.MIN;

    public synchronized Snapshot fetch() throws IOException, InterruptedException {
        Instant now = Instant.now();
        if (cachedSnapshot != null && now.isBefore(cacheExpiresAt)) {
            return cachedSnapshot;
        }

        HttpRequest request = HttpRequest.newBuilder(ENDPOINT)
                .timeout(Duration.ofSeconds(25))
                .header("Accept", "application/json")
                .header("User-Agent", "WealthIndex/1.0")
                .GET()
                .build();
        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) {
            throw new IOException("Forbes returned HTTP " + response.statusCode() + ".");
        }

        try {
            JsonObject root = JsonParser.parseString(response.body()).getAsJsonObject();
            JsonArray people = root.getAsJsonObject("personList").getAsJsonArray("personsLists");
            Instant fetchedAt = Instant.now();
            List<Billionaire> billionaires = new ArrayList<>(people.size());
            for (JsonElement element : people) {
                JsonObject person = element.getAsJsonObject();
                String name = stringValue(person, "personName");
                double netWorth = numberValue(person, "finalWorthBillions");
                if (!Double.isFinite(netWorth)) {
                    netWorth = numberValue(person, "finalWorth") / 1000;
                }
                if (name.isBlank() || !Double.isFinite(netWorth) || netWorth <= 0) {
                    continue;
                }
                String id = "f-" + UUID.nameUUIDFromBytes(
                        name.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8)
                );
                billionaires.add(new Billionaire(
                        id,
                        integerValue(person, "rank"),
                        name,
                        netWorth,
                        stringValue(person, "countryOfCitizenship"),
                        industryValue(person),
                        stringValue(person, "source"),
                        fetchedAt.toString(),
                        false,
                        false
                ));
            }
            if (billionaires.isEmpty()) {
                throw new IOException("Forbes returned no usable ranking entries.");
            }
            cachedSnapshot = new Snapshot(fetchedAt.toString(), List.copyOf(billionaires));
            cacheExpiresAt = fetchedAt.plus(CACHE_DURATION);
            return cachedSnapshot;
        } catch (RuntimeException exception) {
            throw new IOException("Forbes returned an unreadable ranking response.", exception);
        }
    }

    public record Snapshot(String fetchedAt, List<Billionaire> billionaires) {
    }

    private static String stringValue(JsonObject object, String key) {
        JsonElement value = object.get(key);
        return value == null || value.isJsonNull() ? "" : value.getAsString().trim();
    }

    private static double numberValue(JsonObject object, String key) {
        JsonElement value = object.get(key);
        return value == null || value.isJsonNull() ? Double.NaN : value.getAsDouble();
    }

    private static int integerValue(JsonObject object, String key) {
        JsonElement value = object.get(key);
        if (value == null || value.isJsonNull()) {
            return 0;
        }
        try {
            return value.getAsInt();
        } catch (NumberFormatException exception) {
            return 0;
        }
    }

    private static String industryValue(JsonObject person) {
        JsonElement industries = person.get("industries");
        if (industries == null || !industries.isJsonArray()) {
            return "";
        }
        List<String> values = new ArrayList<>();
        for (JsonElement industry : industries.getAsJsonArray()) {
            if (!industry.isJsonNull() && !industry.getAsString().isBlank()) {
                values.add(industry.getAsString().trim());
            }
        }
        return String.join(", ", values);
    }
}
