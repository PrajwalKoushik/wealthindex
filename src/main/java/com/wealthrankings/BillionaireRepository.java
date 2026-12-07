package com.wealthrankings;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class BillionaireRepository {
    private final String jdbcUrl;

    public BillionaireRepository(Path databasePath) throws IOException, SQLException {
        Path absolutePath = databasePath.toAbsolutePath();
        Path parent = absolutePath.getParent();
        if (parent != null) {
            Files.createDirectories(parent);
        }
        jdbcUrl = "jdbc:sqlite:" + absolutePath;
        initialize();
    }

    public Map<String, OverrideEntry> findOverrides() throws SQLException {
        String sql = """
                SELECT id, name, net_worth, country, industry, company, as_of, hidden
                FROM billionaire_overrides
                """;
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(sql);
             ResultSet rows = statement.executeQuery()) {
            Map<String, OverrideEntry> overrides = new LinkedHashMap<>();
            while (rows.next()) {
                Billionaire billionaire = new Billionaire(
                        rows.getString("id"),
                        0,
                        rows.getString("name"),
                        rows.getDouble("net_worth"),
                        rows.getString("country"),
                        rows.getString("industry"),
                        rows.getString("company"),
                        rows.getString("as_of"),
                        false,
                        true
                );
                overrides.put(billionaire.id(), new OverrideEntry(billionaire, rows.getBoolean("hidden")));
            }
            return overrides;
        }
    }

    public List<Billionaire> findLocalEntries() throws SQLException {
        String sql = """
                SELECT id, name, net_worth, country, industry, company, as_of
                FROM billionaire_local_entries
                ORDER BY created_at ASC
                """;
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(sql);
             ResultSet rows = statement.executeQuery()) {
            List<Billionaire> billionaires = new ArrayList<>();
            while (rows.next()) {
                billionaires.add(readLocalBillionaire(rows));
            }
            return billionaires;
        }
    }

    public Billionaire createLocal(String name, double netWorth, String country, String industry, String company)
            throws SQLException {
        String id = "l-" + UUID.randomUUID();
        String asOf = Instant.now().toString();
        String sql = """
                INSERT INTO billionaire_local_entries (id, name, net_worth, country, industry, company, as_of, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """;
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, id);
            statement.setString(2, name);
            statement.setDouble(3, netWorth);
            statement.setString(4, country);
            statement.setString(5, industry);
            statement.setString(6, company);
            statement.setString(7, asOf);
            statement.setString(8, asOf);
            statement.executeUpdate();
        }
        return new Billionaire(id, 0, name, netWorth, country, industry, company, asOf, true, false);
    }

    public Billionaire updateLocal(
            String id, String name, double netWorth, String country, String industry, String company
    ) throws SQLException {
        String asOf = Instant.now().toString();
        String sql = """
                UPDATE billionaire_local_entries
                SET name = ?, net_worth = ?, country = ?, industry = ?, company = ?, as_of = ?
                WHERE id = ?
                """;
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, name);
            statement.setDouble(2, netWorth);
            statement.setString(3, country);
            statement.setString(4, industry);
            statement.setString(5, company);
            statement.setString(6, asOf);
            statement.setString(7, id);
            if (statement.executeUpdate() == 0) {
                return null;
            }
        }
        return new Billionaire(id, 0, name, netWorth, country, industry, company, asOf, true, false);
    }

    public boolean deleteLocal(String id) throws SQLException {
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(
                     "DELETE FROM billionaire_local_entries WHERE id = ?")) {
            statement.setString(1, id);
            return statement.executeUpdate() > 0;
        }
    }

    public void saveOverride(Billionaire billionaire) throws SQLException {
        String sql = """
                INSERT INTO billionaire_overrides (id, name, net_worth, country, industry, company, as_of, hidden)
                VALUES (?, ?, ?, ?, ?, ?, ?, 0)
                ON CONFLICT(id) DO UPDATE SET
                    name = excluded.name,
                    net_worth = excluded.net_worth,
                    country = excluded.country,
                    industry = excluded.industry,
                    company = excluded.company,
                    as_of = excluded.as_of,
                    hidden = 0
                """;
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, billionaire.id());
            statement.setString(2, billionaire.name());
            statement.setDouble(3, billionaire.netWorth());
            statement.setString(4, billionaire.country());
            statement.setString(5, billionaire.industry());
            statement.setString(6, billionaire.company());
            statement.setString(7, billionaire.asOf());
            statement.executeUpdate();
        }
    }

    public void hideSourceEntry(String id) throws SQLException {
        String sql = """
                INSERT INTO billionaire_overrides (id, name, net_worth, country, industry, company, as_of, hidden)
                VALUES (?, '', 0, '', '', '', ?, 1)
                ON CONFLICT(id) DO UPDATE SET hidden = 1, as_of = excluded.as_of
                """;
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, id);
            statement.setString(2, Instant.now().toString());
            statement.executeUpdate();
        }
    }

    public record OverrideEntry(Billionaire billionaire, boolean hidden) {
    }

    private void initialize() throws SQLException {
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement("""
                     CREATE TABLE IF NOT EXISTS billionaire_overrides (
                         id TEXT PRIMARY KEY,
                         name TEXT NOT NULL,
                         net_worth REAL NOT NULL,
                         country TEXT NOT NULL,
                         industry TEXT NOT NULL,
                         company TEXT NOT NULL,
                         as_of TEXT NOT NULL,
                         hidden INTEGER NOT NULL DEFAULT 0
                     )
                     """)) {
            statement.execute();
        }
        try (Connection connection = connect();
             PreparedStatement statement = connection.prepareStatement("""
                     CREATE TABLE IF NOT EXISTS billionaire_local_entries (
                         id TEXT PRIMARY KEY,
                         name TEXT NOT NULL,
                         net_worth REAL NOT NULL CHECK (net_worth > 0),
                         country TEXT NOT NULL,
                         industry TEXT NOT NULL,
                         company TEXT NOT NULL,
                         as_of TEXT NOT NULL,
                         created_at TEXT NOT NULL
                     )
                     """)) {
            statement.execute();
        }
    }

    private Connection connect() throws SQLException {
        return DriverManager.getConnection(jdbcUrl);
    }

    private static Billionaire readLocalBillionaire(ResultSet row) throws SQLException {
        return new Billionaire(
                row.getString("id"),
                0,
                row.getString("name"),
                row.getDouble("net_worth"),
                row.getString("country"),
                row.getString("industry"),
                row.getString("company"),
                row.getString("as_of"),
                true,
                false
        );
    }
}
