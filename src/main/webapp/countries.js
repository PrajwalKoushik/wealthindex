"use strict";

const { getRanking, escapeHtml, formatTimestamp, formatTotal, formatWorth } = window.WealthApi;
const pageSize = 25;
const countryBody = document.getElementById("country-body");
const searchInput = document.getElementById("country-search");
const sortOrder = document.getElementById("country-sort");
const countryLeaders = document.getElementById("country-leaders");
const countryDialog = document.getElementById("country-dialog");
const countryDialogContent = document.getElementById("country-dialog-content");
const errorBox = document.getElementById("countries-error");
let countryGroups = [];
let currentPage = 0;

function groupByCitizenship(entries) {
    const groups = new Map();
    for (const entry of entries) {
        const citizenship = (entry.country || "").trim();
        if (!citizenship) {
            continue;
        }
        if (!groups.has(citizenship)) {
            groups.set(citizenship, { citizenship, netWorth: 0, people: [] });
        }
        const group = groups.get(citizenship);
        group.netWorth += entry.netWorth;
        group.people.push(entry);
    }
    return [...groups.values()];
}

function filteredCountries() {
    const query = searchInput.value.trim().toLocaleLowerCase();
    const filtered = countryGroups.filter((group) => {
        const names = group.people.map((entry) => entry.name).join(" ");
        return `${group.citizenship} ${names}`.toLocaleLowerCase().includes(query);
    });
    if (sortOrder.value === "people") {
        filtered.sort((a, b) => b.people.length - a.people.length || b.netWorth - a.netWorth);
    } else if (sortOrder.value === "name") {
        filtered.sort((a, b) => a.citizenship.localeCompare(b.citizenship));
    } else {
        filtered.sort((a, b) => b.netWorth - a.netWorth);
    }
    return filtered;
}

function renderTable() {
    const filtered = filteredCountries();
    const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
    currentPage = Math.min(currentPage, pageCount - 1);
    const start = currentPage * pageSize;
    const page = filtered.slice(start, start + pageSize);
    countryBody.innerHTML = page.length ? page.map((group, index) => {
        const leaders = group.people.slice(0, 3).map((entry) => entry.name).join(", ");
        const remaining = group.people.length - 3;
        return `
            <tr>
                <td class="rank-cell">${String(start + index + 1).padStart(2, "0")}</td>
                <td><strong><button class="source-trigger country-trigger" type="button" data-country="${escapeHtml(group.citizenship)}">${escapeHtml(group.citizenship)}</button></strong></td>
                <td>${group.people.length.toLocaleString()}</td>
                <td class="worth-cell">${formatTotal(group.netWorth)}</td>
                <td>${escapeHtml(leaders)}${remaining > 0 ? `, +${remaining.toLocaleString()} more` : ""}</td>
            </tr>
        `;
    }).join("") : '<tr><td class="table-loading" colspan="5">No citizenships match this search.</td></tr>';
    document.getElementById("country-result-count").textContent =
        `Showing ${filtered.length ? start + 1 : 0}–${Math.min(start + pageSize, filtered.length)} of ${filtered.length} citizenships`;
    document.getElementById("country-page-label").textContent = `Page ${currentPage + 1} of ${pageCount}`;
    document.getElementById("country-previous").disabled = currentPage === 0;
    document.getElementById("country-next").disabled = currentPage >= pageCount - 1;
}

function renderCountryDetails(group) {
    const people = [...group.people].sort((a, b) => b.netWorth - a.netWorth);
    const members = people.slice(0, 15).map((entry) => `
        <li><span>${escapeHtml(entry.name)} <small>World rank ${escapeHtml(entry.rank)}</small></span><strong>${formatWorth(entry.netWorth)}</strong></li>
    `).join("");
    const morePeople = people.length - 15;
    const allSources = [...new Set(people.map((entry) => (entry.company || "").trim()).filter(Boolean))];
    const sources = allSources.slice(0, 5);
    const sourceSummary = sources.length
        ? `${sources.join(", ")}${allSources.length > sources.length ? `, +${(allSources.length - sources.length).toLocaleString()} more` : ""}`
        : "Not supplied";
    const industries = [...new Set(people.flatMap((entry) =>
        (entry.industry || "").split(",").map((industry) => industry.trim()).filter(Boolean)
    ))].sort((a, b) => a.localeCompare(b));

    countryDialogContent.innerHTML = `
        <div class="profile-heading">
            <p class="eyebrow">FORBES CITIZENSHIP GROUP</p>
            <button class="dialog-close" type="button" aria-label="Close country details">×</button>
        </div>
        <h2 class="country-dialog-title" id="country-dialog-title">${escapeHtml(group.citizenship)}</h2>
        <dl class="profile-facts">
            <div><dt>RANKED PEOPLE</dt><dd>${people.length.toLocaleString()}</dd></div>
            <div><dt>COMBINED NET WORTH</dt><dd>${formatTotal(group.netWorth)}</dd></div>
            <div><dt>INDUSTRIES</dt><dd>${escapeHtml(industries.length ? industries.join(", ") : "Not supplied")}</dd></div>
            <div><dt>WEALTH SOURCES AMONG TOP PEOPLE</dt><dd>${escapeHtml(sourceSummary)}</dd></div>
        </dl>
        <div class="country-members">
            <h3>Highest-ranked people</h3>
            <ul>${members}</ul>
            ${morePeople > 0 ? `<p>And ${morePeople.toLocaleString()} more ranked ${morePeople === 1 ? "person" : "people"}.</p>` : ""}
        </div>
        <p class="source-attribution">Citizenship and ranking data: Forbes · Group net worth is not national GDP or total wealth.</p>
    `;
    countryDialogContent.querySelector(".dialog-close").addEventListener("click", () => countryDialog.close());
}

function render(data) {
    countryGroups = groupByCitizenship(data.billionaires);
    const reportedPeople = countryGroups.reduce((count, group) => count + group.people.length, 0);
    const missingPeople = data.billionaires.length - reportedPeople;
    const topGroups = [...countryGroups].sort((a, b) => b.netWorth - a.netWorth).slice(0, 3);
    const mostPeopleGroup = [...countryGroups].sort((a, b) => b.people.length - a.people.length || b.netWorth - a.netWorth)[0];

    document.getElementById("country-count").textContent = countryGroups.length.toLocaleString();
    document.getElementById("country-people").textContent = reportedPeople.toLocaleString();
    document.getElementById("country-missing").textContent =
        missingPeople ? `${missingPeople.toLocaleString()} without supplied citizenship excluded` : "All ranked people represented";
    document.getElementById("country-disclaimer").textContent =
        `Citizenships are grouped exactly as supplied in the ranking. ${missingPeople.toLocaleString()} people without supplied citizenship are excluded. Combined net worth describes ranked people, not national wealth or GDP.`;
    document.getElementById("countries-meta").textContent =
        `${data.source} · Fetched ${formatTimestamp(data.fetchedAt)}`;

    const largest = topGroups[0];
    document.getElementById("country-largest").textContent = largest ? formatTotal(largest.netWorth) : "—";
    document.getElementById("country-largest-label").textContent = largest ? largest.citizenship : "Combined net worth";
    document.getElementById("country-most-people").textContent =
        mostPeopleGroup ? mostPeopleGroup.people.length.toLocaleString() : "—";
    document.getElementById("country-most-people-label").textContent =
        mostPeopleGroup ? mostPeopleGroup.citizenship : "Citizenship";
    countryLeaders.innerHTML = topGroups.length ? topGroups.map((group, index) => `
        <article class="featured-card">
            <div class="featured-top"><span>TOP CITIZENSHIP GROUP</span><span>${String(index + 1).padStart(2, "0")}</span></div>
            <h3 class="featured-name"><button class="source-trigger source-card-trigger country-trigger" type="button" data-country="${escapeHtml(group.citizenship)}">${escapeHtml(group.citizenship)}</button></h3>
            <span class="featured-company">${group.people.length.toLocaleString()} ranked ${group.people.length === 1 ? "person" : "people"}</span>
            <span class="featured-worth">${formatTotal(group.netWorth)}</span>
        </article>
    `).join("") : '<p class="loading-note">No citizenship values were supplied.</p>';
    renderTable();
}

function openCountryDetails(country) {
    const group = countryGroups.find((candidate) => candidate.citizenship === country);
    if (!group) {
        return;
    }
    renderCountryDetails(group);
    countryDialog.showModal();
}

searchInput.addEventListener("input", () => { currentPage = 0; renderTable(); });
sortOrder.addEventListener("change", () => { currentPage = 0; renderTable(); });
document.getElementById("country-previous").addEventListener("click", () => { currentPage--; renderTable(); });
document.getElementById("country-next").addEventListener("click", () => { currentPage++; renderTable(); });
countryBody.addEventListener("click", (event) => {
    const trigger = event.target.closest(".country-trigger");
    if (trigger) {
        openCountryDetails(trigger.dataset.country);
    }
});
countryLeaders.addEventListener("click", (event) => {
    const trigger = event.target.closest(".country-trigger");
    if (trigger) {
        openCountryDetails(trigger.dataset.country);
    }
});

(async function loadCountries() {
    try {
        render(await getRanking());
    } catch (error) {
        countryBody.innerHTML = "";
        countryLeaders.innerHTML = "";
        document.getElementById("countries-meta").textContent = "Live ranking unavailable";
        errorBox.textContent = `${error.message} Country rankings are unavailable until live data can be loaded.`;
        errorBox.hidden = false;
    }
})();
