"use strict";

const { getRanking, getProfile, escapeHtml, displayValue, formatTimestamp, formatTotal, formatWorth } = window.WealthApi;
const pageSize = 25;
const sourceBody = document.getElementById("source-body");
const searchInput = document.getElementById("source-search");
const industryFilter = document.getElementById("source-industry-filter");
const sortOrder = document.getElementById("source-sort");
const errorBox = document.getElementById("source-error");
const sourceLeaders = document.getElementById("source-leaders");
const sourceDialog = document.getElementById("source-dialog");
const sourceDialogContent = document.getElementById("source-dialog-content");
let sourceGroups = [];
let currentPage = 0;
let profileRequest = 0;

function industriesFor(entry) {
    return entry.industry.split(",").map((industry) => industry.trim()).filter(Boolean);
}

function groupSources(entries) {
    const groups = new Map();
    for (const entry of entries) {
        const source = entry.company.trim() || "Not supplied";
        if (!groups.has(source)) {
            groups.set(source, { source, netWorth: 0, people: [], industries: new Set() });
        }
        const group = groups.get(source);
        group.netWorth += entry.netWorth;
        group.people.push(entry);
        industriesFor(entry).forEach((industry) => group.industries.add(industry));
    }
    return [...groups.values()].map((group) => ({
        ...group,
        industries: [...group.industries].sort((a, b) => a.localeCompare(b))
    }));
}

function filteredSources() {
    const query = searchInput.value.trim().toLocaleLowerCase();
    const industry = industryFilter.value;
    const filtered = sourceGroups.filter((group) => {
        const searchable = `${group.source} ${group.people.map((entry) => entry.name).join(" ")} ${group.industries.join(" ")}`
            .toLocaleLowerCase();
        return searchable.includes(query) && (!industry || group.industries.includes(industry));
    });
    if (sortOrder.value === "people") {
        filtered.sort((a, b) => b.people.length - a.people.length || b.netWorth - a.netWorth);
    } else if (sortOrder.value === "name") {
        filtered.sort((a, b) => a.source.localeCompare(b.source));
    } else {
        filtered.sort((a, b) => b.netWorth - a.netWorth);
    }
    return filtered;
}

function renderTable() {
    const filtered = filteredSources();
    const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
    currentPage = Math.min(currentPage, pageCount - 1);
    const start = currentPage * pageSize;
    const page = filtered.slice(start, start + pageSize);
    sourceBody.innerHTML = page.length ? page.map((group, index) => {
        const names = group.people.slice(0, 3).map((entry) => entry.name).join(", ");
        const remaining = group.people.length - 3;
        const peopleSummary = `${names}${remaining > 0 ? `, +${remaining} more` : ""}`;
        return `
            <tr>
                <td class="rank-cell">${String(start + index + 1).padStart(2, "0")}</td>
                <td><div class="source-name-cell"><strong><button class="source-trigger" type="button" data-source="${escapeHtml(group.source)}">${escapeHtml(group.source)}</button></strong><small>${escapeHtml(peopleSummary)}</small></div></td>
                <td>${group.people.length.toLocaleString()}</td>
                <td class="worth-cell">${formatTotal(group.netWorth)}</td>
                <td>${escapeHtml(group.industries.length ? group.industries.join(", ") : "Not supplied")}</td>
            </tr>
        `;
    }).join("") : '<tr><td class="table-loading" colspan="5">No wealth sources match the selected search or industry.</td></tr>';
    document.getElementById("source-result-count").textContent =
        `Showing ${filtered.length ? start + 1 : 0}â€“${Math.min(start + pageSize, filtered.length)} of ${filtered.length} source groups`;
    document.getElementById("source-page-label").textContent = `Page ${currentPage + 1} of ${pageCount}`;
    document.getElementById("source-previous").disabled = currentPage === 0;
    document.getElementById("source-next").disabled = currentPage >= pageCount - 1;
}

function renderSourceDetails(group) {
    const industries = group.industries.length ? group.industries.join(", ") : "Not supplied";
    const people = [...group.people].sort((a, b) => b.netWorth - a.netWorth).slice(0, 10);
    const peopleMarkup = people.map((entry) => `
        <li><span>${escapeHtml(entry.name)} <small>Rank ${escapeHtml(entry.rank)}</small></span><strong>${formatWorth(entry.netWorth)}</strong></li>
    `).join("");
    const morePeople = group.people.length - people.length;

    sourceDialogContent.innerHTML = `
        <div class="profile-heading">
            <p class="eyebrow">FORBES WEALTH SOURCE</p>
            <button class="dialog-close" type="button" aria-label="Close source details">Ã—</button>
        </div>
        <div class="profile-identity">
            <div class="profile-image profile-image-empty" id="source-profile-image" aria-hidden="true">WS</div>
            <div><h2 id="source-dialog-title">${escapeHtml(group.source)}</h2>
                <p>${group.people.length.toLocaleString()} associated ${group.people.length === 1 ? "person" : "people"}</p></div>
        </div>
        <dl class="profile-facts">
            <div><dt>RANKED PEOPLE</dt><dd>${group.people.length.toLocaleString()}</dd></div>
            <div><dt>COMBINED NET WORTH</dt><dd>${formatTotal(group.netWorth)}</dd></div>
            <div><dt>INDUSTRIES</dt><dd>${escapeHtml(industries)}</dd></div>
            <div><dt>MEASURE</dt><dd>People's estimated wealth, not company value</dd></div>
        </dl>
        <div class="source-people">
            <h3>Associated billionaires</h3>
            <ul>${peopleMarkup}</ul>
            ${morePeople > 0 ? `<p>And ${morePeople.toLocaleString()} more ranked ${morePeople === 1 ? "person" : "people"}.</p>` : ""}
        </div>
        <section class="source-public-info" id="source-public-info" aria-live="polite">
            <p class="source-profile-status" role="status">Loading a matching Wikipedia referenceâ€¦</p>
        </section>
        <p class="source-attribution">Group data: Forbes ranking · Public reference: Wikipedia</p>
    `;
}

async function openSourceDetails(group) {
    const requestId = ++profileRequest;
    renderSourceDetails(group);
    sourceDialog.showModal();
    if (group.source === "Not supplied") {
        updateSourceProfile(null, "No source label was supplied for these people.");
        return;
    }

    try {
        const profile = await getProfile(group.source, false);
        if (requestId === profileRequest && sourceDialog.open) {
            updateSourceProfile(profile);
        }
    } catch (error) {
        if (requestId === profileRequest && sourceDialog.open) {
            updateSourceProfile(null, `${error.message} Forbes source details are still shown above.`);
        }
    }
}

function updateSourceProfile(profile, message = "") {
    const image = document.getElementById("source-profile-image");
    const info = document.getElementById("source-public-info");
    const imageUrl = profile ? safeExternalUrl(profile.imageUrl) : "";
    if (!image || !info) {
        return;
    }
    if (profile && imageUrl) {
        image.outerHTML = `<img class="profile-image" id="source-profile-image" src="${escapeHtml(imageUrl)}" alt="Image for ${escapeHtml(profile.name)}">`;
    }
    info.innerHTML = profile
        ? `<p class="eyebrow">PUBLIC REFERENCE · WIKIPEDIA</p>
            <p class="source-public-description">${escapeHtml(displayValue(profile.description))}</p>
            <p class="profile-biography">${escapeHtml(displayValue(profile.biography))}</p>
            ${safeExternalUrl(profile.articleUrl) ? `<a class="profile-source-link" href="${escapeHtml(safeExternalUrl(profile.articleUrl))}" target="_blank" rel="noopener noreferrer">Read full article on Wikipedia â†—</a>` : ""}`
        : `<p class="source-profile-status" role="status">${escapeHtml(message)}</p>`;
}

function safeExternalUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch {
        return "";
    }
}

function render(data) {
    sourceGroups = groupSources(data.billionaires);
    const reportedGroups = sourceGroups.filter((group) => group.source !== "Not supplied");
    const industries = [...new Set(data.billionaires.flatMap(industriesFor))].sort((a, b) => a.localeCompare(b));
    const topGroups = [...reportedGroups].sort((a, b) => b.netWorth - a.netWorth).slice(0, 3);

    document.getElementById("source-people").textContent = data.count.toLocaleString();
    document.getElementById("source-count").textContent = reportedGroups.length.toLocaleString();
    document.getElementById("source-industries").textContent = industries.length.toLocaleString();
    document.getElementById("sources-meta").textContent =
        `${data.source} · Fetched ${formatTimestamp(data.fetchedAt)}`;

    const largest = topGroups[0];
    document.getElementById("source-largest").textContent = largest ? formatTotal(largest.netWorth) : "—";
    document.getElementById("source-largest-label").textContent = largest ? largest.source : "Combined net worth";
    sourceLeaders.innerHTML = topGroups.length ? topGroups.map((group, index) => `
        <article class="featured-card">
            <div class="featured-top"><span>TOP SOURCE GROUP</span><span>${String(index + 1).padStart(2, "0")}</span></div>
            <h3 class="featured-name"><button class="source-trigger source-card-trigger" type="button" data-source="${escapeHtml(group.source)}">${escapeHtml(group.source)}</button></h3>
            <span class="featured-company">${group.people.length.toLocaleString()} ranked ${group.people.length === 1 ? "person" : "people"}</span>
            <span class="featured-worth">${formatTotal(group.netWorth)}</span>
        </article>
    `).join("") : '<p class="loading-note">No wealth source values were supplied.</p>';

    industryFilter.innerHTML = '<option value="">All industries</option>' +
        industries.map((industry) => `<option value="${escapeHtml(industry)}">${escapeHtml(industry)}</option>`).join("");
    renderTable();
}

searchInput.addEventListener("input", () => { currentPage = 0; renderTable(); });
industryFilter.addEventListener("change", () => { currentPage = 0; renderTable(); });
sortOrder.addEventListener("change", () => { currentPage = 0; renderTable(); });
document.getElementById("source-previous").addEventListener("click", () => { currentPage--; renderTable(); });
document.getElementById("source-next").addEventListener("click", () => { currentPage++; renderTable(); });
sourceBody.addEventListener("click", (event) => {
    const trigger = event.target.closest(".source-trigger");
    if (!trigger) {
        return;
    }
    const group = sourceGroups.find((candidate) => candidate.source === trigger.dataset.source);
    if (group) {
        openSourceDetails(group);
    }
});
sourceLeaders.addEventListener("click", (event) => {
    const trigger = event.target.closest(".source-trigger");
    if (!trigger) {
        return;
    }
    const group = sourceGroups.find((candidate) => candidate.source === trigger.dataset.source);
    if (group) {
        openSourceDetails(group);
    }
});

(async function loadSources() {
    try {
        render(await getRanking());
    } catch (error) {
        sourceBody.innerHTML = "";
        document.getElementById("source-leaders").innerHTML = "";
        document.getElementById("sources-meta").textContent = "Live ranking unavailable";
        errorBox.textContent = `${error.message} Wealth sources are unavailable until live ranking data can be loaded.`;
        errorBox.hidden = false;
    }
})();
