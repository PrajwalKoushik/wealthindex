package com.wealthrankings;

import com.google.gson.JsonArray;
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
import java.time.Period;
import java.time.format.DateTimeParseException;
import java.util.Locale;

public final class PublicProfileClient {
    private static final String WIKIPEDIA_API = "https://en.wikipedia.org/w/api.php";
    private static final String WIKIPEDIA_SUMMARY = "https://en.wikipedia.org/api/rest_v1/page/summary/";
    private static final String WIKIDATA_API = "https://www.wikidata.org/w/api.php";
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(12);

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    public ProfileResult fetch(String personName) throws IOException, InterruptedException {
        return fetch(personName, true);
    }

    public ProfileResult fetch(String personName, boolean includeAge) throws IOException, InterruptedException {
        JsonObject searchResponse = getJson(URI.create(WIKIPEDIA_API
                + "?action=query&list=search&srsearch=" + encodeQuery(personName)
                + "&format=json&utf8=1&srlimit=5"), "https://en.wikipedia.org");
        JsonElement query = searchResponse.get("query");
        JsonArray results = query != null && query.isJsonObject()
                ? query.getAsJsonObject().getAsJsonArray("search")
                : null;
        if (results == null) {
            throw new IOException("Wikipedia returned an unreadable search response.");
        }
        JsonObject exactMatch = null;
        for (JsonElement result : results) {
            JsonObject candidate = result.getAsJsonObject();
            if (normalize(title(candidate)).equals(normalize(personName))) {
                exactMatch = candidate;
                break;
            }
        }
        if (exactMatch == null) {
            throw new ProfileNotFoundException("No matching Wikipedia profile was found for this name.");
        }

        String pageTitle = title(exactMatch);
        JsonObject summary = getJson(URI.create(WIKIPEDIA_SUMMARY + encodePath(pageTitle)),
                "https://en.wikipedia.org");
        if ("disambiguation".equals(stringValue(summary, "type"))) {
            throw new ProfileNotFoundException("Wikipedia returned an ambiguous profile for this name.");
        }

        String wikidataId = stringValue(summary, "wikibase_item");
        Integer age = null;
        String ageStatus = includeAge ? "Age is not available in Wikidata." : "";
        String ageWarning = "";
        if (includeAge && wikidataId.matches("Q[0-9]+")) {
            try {
                age = fetchAge(wikidataId);
                ageStatus = age == null ? "Age is not available in Wikidata." : "Age from Wikidata";
            } catch (IOException exception) {
                ageStatus = "Wikidata age lookup is currently unavailable.";
                ageWarning = exception.getMessage();
            }
        }

        String articleUrl = stringValue(summary, "content_urls", "desktop", "page");
        String imageUrl = stringValue(summary, "thumbnail", "source");
        return new ProfileResult(new Profile(
                stringValue(summary, "title"),
                stringValue(summary, "description"),
                stringValue(summary, "extract"),
                imageUrl,
                articleUrl,
                age,
                ageStatus
        ), ageWarning);
    }

    private Integer fetchAge(String wikidataId) throws IOException, InterruptedException {
        JsonObject response = getJson(URI.create(WIKIDATA_API
                + "?action=wbgetentities&ids=" + wikidataId + "&props=claims&format=json"),
                "https://www.wikidata.org");
        JsonElement entitiesElement = response.get("entities");
        JsonObject entities = entitiesElement != null && entitiesElement.isJsonObject()
                ? entitiesElement.getAsJsonObject()
                : null;
        JsonObject entity = entities == null || !entities.has(wikidataId)
                || !entities.get(wikidataId).isJsonObject()
                ? null
                : entities.getAsJsonObject(wikidataId);
        JsonObject claims = entity == null ? null : entity.getAsJsonObject("claims");
        JsonElement birthDatesElement = claims == null ? null : claims.get("P569");
        JsonArray birthDates = birthDatesElement != null && birthDatesElement.isJsonArray()
                ? birthDatesElement.getAsJsonArray()
                : null;
        if (birthDates == null || birthDates.isEmpty()) {
            return null;
        }
        for (JsonElement claim : birthDates) {
            JsonObject mainsnak = claim.getAsJsonObject().getAsJsonObject("mainsnak");
            JsonObject datavalue = mainsnak == null ? null : mainsnak.getAsJsonObject("datavalue");
            JsonObject value = datavalue == null ? null : datavalue.getAsJsonObject("value");
            String time = value == null ? "" : stringValue(value, "time");
            if (time.length() < 11) {
                continue;
            }
            try {
                LocalDate birthDate = LocalDate.parse(time.substring(1, 11));
                if (!birthDate.isAfter(LocalDate.now())) {
                    return Period.between(birthDate, LocalDate.now()).getYears();
                }
            } catch (DateTimeParseException ignored) {
                continue;
            }
        }
        return null;
    }

    private JsonObject getJson(URI uri, String origin) throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(uri)
                .timeout(REQUEST_TIMEOUT)
                .header("Accept", "application/json")
                .header("User-Agent", "WealthIndex/1.0 (public profile lookup)")
                .header("Origin", origin)
                .GET()
                .build();
        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) {
            throw new IOException("Profile provider returned HTTP " + response.statusCode() + ".");
        }
        try {
            return JsonParser.parseString(response.body()).getAsJsonObject();
        } catch (JsonParseException exception) {
            throw new IOException("Profile provider returned an unreadable response.", exception);
        }
    }

    private static String title(JsonObject object) {
        return stringValue(object, "title");
    }

    private static String stringValue(JsonObject object, String... path) {
        JsonElement value = object;
        for (String part : path) {
            if (value == null || !value.isJsonObject()) {
                return "";
            }
            value = value.getAsJsonObject().get(part);
        }
        return value == null || value.isJsonNull() ? "" : value.getAsString().trim();
    }

    private static String normalize(String value) {
        return value.trim().replace('_', ' ').replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    private static String encodeQuery(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    private static String encodePath(String value) {
        return URLEncoder.encode(value.replace(' ', '_'), StandardCharsets.UTF_8).replace("+", "%20");
    }

    public record Profile(
            String name,
            String description,
            String biography,
            String imageUrl,
            String articleUrl,
            Integer age,
            String ageStatus
    ) {
    }

    public record ProfileResult(Profile profile, String ageWarning) {
    }

    public static final class ProfileNotFoundException extends IOException {
        public ProfileNotFoundException(String message) {
            super(message);
        }
    }
}
