package com.wealthrankings;

import java.io.IOException;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

public final class BillionaireService {
    private final ForbesClient forbesClient;
    private final BillionaireRepository repository;

    public BillionaireService(ForbesClient forbesClient, BillionaireRepository repository) {
        this.forbesClient = forbesClient;
        this.repository = repository;
    }

    public RankingResponse getRanking() throws IOException, InterruptedException, SQLException {
        ForbesClient.Snapshot source = forbesClient.fetch();
        Map<String, BillionaireRepository.OverrideEntry> overrides = repository.findOverrides();
        List<Billionaire> entries = new ArrayList<>();
        for (Billionaire original : source.billionaires()) {
            BillionaireRepository.OverrideEntry override = overrides.get(original.id());
            if (override == null) {
                entries.add(original);
            } else if (!override.hidden()) {
                entries.add(override.billionaire());
            }
        }
        entries.addAll(repository.findLocalEntries());
        entries.sort(Comparator.comparingDouble(Billionaire::netWorth).reversed());
        List<Billionaire> ranked = new ArrayList<>(entries.size());
        for (int index = 0; index < entries.size(); index++) {
            Billionaire entry = entries.get(index);
            ranked.add(new Billionaire(
                    entry.id(),
                    index + 1,
                    entry.name(),
                    entry.netWorth(),
                    entry.country(),
                    entry.industry(),
                    entry.company(),
                    entry.asOf(),
                    entry.local(),
                    entry.modified()
            ));
        }
        return new RankingResponse("Forbes Real-Time Billionaires", source.fetchedAt(), ranked.size(), ranked);
    }

    public Billionaire createLocal(String name, double netWorth, String country, String industry, String company)
            throws SQLException {
        return repository.createLocal(name, netWorth, country, industry, company);
    }

    public Billionaire update(
            String id, String name, double netWorth, String country, String industry, String company
    ) throws IOException, InterruptedException, SQLException {
        if (id.startsWith("l-")) {
            return repository.updateLocal(id, name, netWorth, country, industry, company);
        }
        boolean exists = forbesClient.fetch().billionaires().stream().anyMatch(entry -> entry.id().equals(id));
        if (!exists) {
            return null;
        }
        Billionaire override = new Billionaire(
                id,
                0,
                name,
                netWorth,
                country,
                industry,
                company,
                Instant.now().toString(),
                false,
                true
        );
        repository.saveOverride(override);
        return override;
    }

    public boolean delete(String id) throws IOException, InterruptedException, SQLException {
        if (id.startsWith("l-")) {
            return repository.deleteLocal(id);
        }
        boolean exists = forbesClient.fetch().billionaires().stream().anyMatch(entry -> entry.id().equals(id));
        if (!exists) {
            return false;
        }
        repository.hideSourceEntry(id);
        return true;
    }

    public record RankingResponse(String source, String fetchedAt, int count, List<Billionaire> billionaires) {
    }
}
