"use strict";

const { getRanking, escapeHtml, formatTimestamp, formatTotal, formatWorth } = window.WealthApi;

function render(data) {
    const entries = data.billionaires;
    const topTen = entries.slice(0, 10);
    const total = topTen.reduce((sum, entry) => sum + entry.netWorth, 0);
    const industries = new Map();
    const industryNames = new Set();
    const countries = new Set();
    const sources = new Set();
    for (const entry of entries) {
        for (const industry of (entry.industry || "").split(",").map((value) => value.trim()).filter(Boolean)) {
            industryNames.add(industry);
            industries.set(industry, (industries.get(industry) || 0) + 1);
        }
        if (entry.country && entry.country.trim()) {
            countries.add(entry.country.trim());
        }
        if (entry.company && entry.company.trim()) {
            sources.add(entry.company.trim());
        }
    }
    document.getElementById("insight-count").textContent = entries.length.toLocaleString();
    document.getElementById("insight-total").textContent = formatTotal(total);
    document.getElementById("insight-industries").textContent = String(industryNames.size);
    document.getElementById("insight-countries").textContent = String(countries.size);
    document.getElementById("insight-sources").textContent = String(sources.size);
    document.getElementById("insights-meta").textContent =
        `${data.source} · Fetched ${formatTimestamp(data.fetchedAt)}`;

    const maxWorth = topTen[0]?.netWorth || 0;
    document.getElementById("wealth-chart").innerHTML = topTen.length ? topTen.map((entry) => `
        <div class="bar-row">
            <span class="bar-label">${escapeHtml(entry.name)}</span>
            <span class="bar-track"><span class="bar-fill" style="width:${maxWorth ? Math.max(1, entry.netWorth / maxWorth * 100) : 0}%"></span></span>
            <span class="bar-value">${formatWorth(entry.netWorth)}</span>
        </div>
    `).join("") : '<p class="loading-note">No ranking entries were returned.</p>';

    const sortedIndustries = [...industries.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 12);
    const maxCount = sortedIndustries[0]?.[1] || 0;
    document.getElementById("industry-chart").innerHTML = sortedIndustries.length ? sortedIndustries.map(([name, count]) => `
        <div class="category-row">
            <span>${escapeHtml(name)}</span>
            <span class="category-track"><span style="width:${maxCount ? count / maxCount * 100 : 0}%"></span></span>
            <strong>${count.toLocaleString()}</strong>
        </div>
    `).join("") : '<p class="loading-note">No industry values were supplied.</p>';
}

(async function loadInsights() {
    try {
        render(await getRanking());
    } catch (error) {
        document.getElementById("wealth-chart").innerHTML = "";
        document.getElementById("industry-chart").innerHTML = "";
        const message = document.getElementById("insights-error");
        message.textContent = `${error.message} Insights are unavailable until live data can be loaded.`;
        message.hidden = false;
        document.getElementById("insights-meta").textContent = "Live provider unavailable";
    }
})();
