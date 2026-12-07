package com.wealthrankings;

public record Billionaire(
        String id,
        int rank,
        String name,
        double netWorth,
        String country,
        String industry,
        String company,
        String asOf,
        boolean local,
        boolean modified
) {
}
