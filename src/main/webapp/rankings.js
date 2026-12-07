"use strict";

const { getRanking, getProfile, escapeHtml, displayValue, formatTimestamp, formatWorth } = window.WealthApi;

const pageSize = 50;
const body = document.getElementById("ranking-body");
const search = document.getElementById("search-input");
const industryFilter = document.getElementById("industry-filter");
const sortOrder = document.getElementById("sort-order");
const errorBox = document.getElementById("ranking-error");
const profileDialog = document.getElementById("profile-dialog");
const profileContent = document.getElementById("profile-dialog-content");
let entries = [];
let currentPage = 0;
let profileRequest = 0;

function filteredEntries() {
    const query = search.value.trim().toLocaleLowerCase();
    const industry = industryFilter.value;
    const filtered = entries.filter((entry) => {
        const text = `${entry.name} ${entry.industry} ${entry.company} ${entry.country}`.toLocaleLowerCase();
        return text.includes(query) && (!industry || entry.industry === industry);
    });
    if (sortOrder.value === "wealth-desc") {
        filtered.sort((a, b) => b.netWorth - a.netWorth);
    } else if (sortOrder.value === "wealth-asc") {
        filtered.sort((a, b) => a.netWorth - b.netWorth);
    } else if (sortOrder.value === "name") {
        filtered.sort((a, b) => a.name.localeCompare(b.name));
    } else {
        filtered.sort((a, b) => a.rank - b.rank);
    }
    return filtered;
}

function render() {
    const filtered = filteredEntries();
    const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
    currentPage = Math.min(currentPage, pageCount - 1);
    const start = currentPage * pageSize;
    const page = filtered.slice(start, start + pageSize);
    body.innerHTML = page.length ? page.map((entry) => `
        <tr>
            <td class="rank-cell">${String(entry.rank).padStart(2, "0")}</td>
            <td class="person-column"><button class="person-cell profile-cell-trigger" type="button" data-profile-id="${escapeHtml(entry.id)}" aria-label="View profile for ${escapeHtml(entry.name)}">
                <span class="person-initials" aria-hidden="true">${escapeHtml(entry.name.split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase())}</span>
                <span><strong>${escapeHtml(entry.name)}</strong><small>${escapeHtml(displayValue(entry.industry))}</small></span>
            </button></td>
            <td class="worth-cell">${formatWorth(entry.netWorth)}</td>
            <td>${escapeHtml(displayValue(entry.company))}</td>
            <td>${escapeHtml(displayValue(entry.country))}</td>
        </tr>
    `).join("") : '<tr><td class="table-loading" colspan="5">No entries match the selected search or industry.</td></tr>';
    document.getElementById("result-count").textContent =
        `Showing ${filtered.length ? start + 1 : 0}–${Math.min(start + pageSize, filtered.length)} of ${filtered.length} results`;
    document.getElementById("page-label").textContent = `Page ${currentPage + 1} of ${pageCount}`;
    document.getElementById("previous-page").disabled = currentPage === 0;
    document.getElementById("next-page").disabled = currentPage >= pageCount - 1;
}

function renderProfile(entry, profile) {
    const image = profile.imageUrl
        ? `<img class="profile-image" src="${escapeHtml(profile.imageUrl)}" alt="Portrait of ${escapeHtml(profile.name)}">`
        : '<div class="profile-image profile-image-empty" aria-hidden="true">WI</div>';
    const age = profile.age === null
        ? escapeHtml(profile.ageStatus)
        : `${escapeHtml(profile.age)} <small>${escapeHtml(profile.ageStatus)}</small>`;
    const articleLink = profile.articleUrl
        ? `<a class="profile-source-link" href="${escapeHtml(profile.articleUrl)}" target="_blank" rel="noopener noreferrer">Read full profile on Wikipedia ↗</a>`
        : "";
    profileContent.innerHTML = `
        <div class="profile-heading">
            <p class="eyebrow">PUBLIC PROFILE</p>
            <button class="dialog-close" type="button" aria-label="Close profile">×</button>
        </div>
        <div class="profile-identity">
            ${image}
            <div><h2 id="profile-dialog-title">${escapeHtml(profile.name)}</h2>
                <p>${escapeHtml(displayValue(profile.description))}</p></div>
        </div>
        <p class="profile-biography">${escapeHtml(displayValue(profile.biography))}</p>
        <dl class="profile-facts">
            <div><dt>RANK</dt><dd>${escapeHtml(entry.rank)}</dd></div>
            <div><dt>NET WORTH</dt><dd>${formatWorth(entry.netWorth)}</dd></div>
            <div><dt>CITIZENSHIP</dt><dd>${escapeHtml(displayValue(entry.country))}</dd></div>
            <div><dt>INDUSTRY</dt><dd>${escapeHtml(displayValue(entry.industry))}</dd></div>
            <div><dt>AGE</dt><dd>${age}</dd></div>
            <div><dt>WEALTH SOURCE</dt><dd>${escapeHtml(displayValue(entry.company))}</dd></div>
        </dl>
        <div class="profile-footer">${articleLink}<span>Profile text and image: Wikipedia · Age: Wikidata</span></div>
    `;
    profileContent.querySelector(".dialog-close").addEventListener("click", () => profileDialog.close());
}

async function openProfile(entry) {
    const requestId = ++profileRequest;
    profileContent.innerHTML = `
        <div class="profile-heading">
            <p class="eyebrow">PUBLIC PROFILE</p>
            <button class="dialog-close" type="button" aria-label="Close profile">×</button>
        </div>
        <h2 id="profile-dialog-title">${escapeHtml(entry.name)}</h2>
        <p class="profile-loading" role="status">Loading public profile…</p>
    `;
    profileContent.querySelector(".dialog-close").addEventListener("click", () => profileDialog.close());
    profileDialog.showModal();
    try {
        const profile = await getProfile(entry.name);
        if (requestId === profileRequest && profileDialog.open) {
            renderProfile(entry, profile);
        }
    } catch (error) {
        if (requestId === profileRequest && profileDialog.open) {
            profileContent.innerHTML = `
                <div class="profile-heading">
                    <p class="eyebrow">PUBLIC PROFILE</p>
                    <button class="dialog-close" type="button" aria-label="Close profile">×</button>
                </div>
                <h2 id="profile-dialog-title">${escapeHtml(entry.name)}</h2>
                <p class="data-message" role="status">${escapeHtml(error.message)}</p>
            `;
            profileContent.querySelector(".dialog-close").addEventListener("click", () => profileDialog.close());
        }
    }
}

function renderIndustries() {
    const industries = [...new Set(entries.map((entry) => entry.industry).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b));
    industryFilter.innerHTML = '<option value="">All industries</option>' +
        industries.map((industry) => `<option value="${escapeHtml(industry)}">${escapeHtml(industry)}</option>`).join("");
}

search.addEventListener("input", () => { currentPage = 0; render(); });
industryFilter.addEventListener("change", () => { currentPage = 0; render(); });
sortOrder.addEventListener("change", () => { currentPage = 0; render(); });
document.getElementById("previous-page").addEventListener("click", () => { currentPage--; render(); });
document.getElementById("next-page").addEventListener("click", () => { currentPage++; render(); });
body.addEventListener("click", (event) => {
    const trigger = event.target.closest(".profile-cell-trigger");
    if (!trigger) {
        return;
    }
    const entry = entries.find((candidate) => candidate.id === trigger.dataset.profileId);
    if (entry) {
        openProfile(entry);
    }
});

(async function loadRankings() {
    try {
        const data = await getRanking();
        entries = data.billionaires;
        document.getElementById("ranking-meta").textContent =
            `${data.count.toLocaleString()} people · ${data.source} · Fetched ${formatTimestamp(data.fetchedAt)}`;
        renderIndustries();
        render();
    } catch (error) {
        body.innerHTML = `<tr><td class="table-loading" colspan="5">${escapeHtml(error.message)}</td></tr>`;
        errorBox.textContent = "No local or hardcoded ranking is used when the live provider cannot be reached.";
        errorBox.hidden = false;
        document.getElementById("ranking-meta").textContent = "Live ranking unavailable";
    }
})();
