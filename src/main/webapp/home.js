"use strict";

const { getRanking, escapeHtml, formatTimestamp, formatTotal, formatWorth } = window.WealthApi;

const featured = document.getElementById("home-featured");
const errorBox = document.getElementById("home-error");

function render(data) {
    const leaders = data.billionaires.slice(0, 3);
    const topTen = data.billionaires.slice(0, 10);
    const total = topTen.reduce((sum, entry) => sum + entry.netWorth, 0);
    const citizenships = new Set(topTen.map((entry) => entry.country).filter(Boolean));
    const fetched = formatTimestamp(data.fetchedAt);

    document.getElementById("home-count").textContent = data.count.toLocaleString();
    document.getElementById("home-top-total").textContent = formatTotal(total);
    document.getElementById("home-total").textContent = formatTotal(total);
    document.getElementById("home-countries").textContent = String(citizenships.size);
    document.getElementById("home-fetched").textContent = fetched;
    document.getElementById("home-as-of").textContent = fetched;
    document.getElementById("home-source").textContent = `Source: ${data.source}`;
    if (leaders[0]) {
        document.getElementById("home-leader").innerHTML = `
            <span class="leader-rank">${String(leaders[0].rank).padStart(2, "0")}</span>
            <span><strong>${escapeHtml(leaders[0].name)}</strong><small>${escapeHtml(leaders[0].industry || "Industry not supplied")}</small></span>
            <b>${formatWorth(leaders[0].netWorth)}</b>
        `;
    }
    featured.innerHTML = leaders.map((entry) => `
        <article class="featured-card">
            <div class="featured-top"><span>LIVE RANKING</span><span>${String(entry.rank).padStart(2, "0")}</span></div>
            <h3 class="featured-name">${escapeHtml(entry.name)}</h3>
            <span class="featured-company">${escapeHtml(entry.company || "Source not supplied")}</span>
            <span class="featured-worth">${formatWorth(entry.netWorth)}</span>
        </article>
    `).join("") || '<p class="loading-note">The provider did not return ranking entries.</p>';
}

(async function loadHome() {
    try {
        const data = await getRanking();
        render(data);
    } catch (error) {
        featured.innerHTML = "";
        errorBox.textContent = `${error.message} No saved sample ranking is being shown.`;
        errorBox.hidden = false;
        document.getElementById("home-source").textContent = "Live provider unavailable";
    }
})();
