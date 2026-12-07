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
let marketRequest = 0;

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
        `Showing ${filtered.length ? start + 1 : 0}–${Math.min(start + pageSize, filtered.length)} of ${filtered.length} source groups`;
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
            <button class="dialog-close" type="button" aria-label="Close source details">×</button>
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
            <p class="source-profile-status" role="status">Loading a matching Wikipedia reference…</p>
        </section>
        <section class="market-section" aria-labelledby="market-section-title">
            <div>
                <p class="eyebrow">OPTIONAL · FMP MARKET DATA</p>
                <h3 id="market-section-title">Public-company data</h3>
                <p class="market-note">Search and confirm the listed company that matches this Forbes source. Market data describes the company, not the billionaire’s personal wealth.</p>
            </div>
            <form class="market-search-form" id="market-search-form">
                <label for="market-company-query">Company name or ticker</label>
                <div class="market-search-controls">
                    <input id="market-company-query" name="query" type="search" maxlength="100" value="${escapeHtml(group.source === "Not supplied" ? "" : group.source)}" autocomplete="off">
                    <button class="button button-quiet" type="submit">Find listed companies</button>
                </div>
            </form>
            <p class="market-status" id="market-search-status" role="status">Search, then verify the company and ticker before loading data.</p>
            <div class="market-search-results" id="market-search-results"></div>
            <div class="market-company-data" id="market-company-data"></div>
        </section>
        <p class="source-attribution">Group data: Forbes ranking · Public reference: Wikipedia · Market data, when available: FMP</p>
    `;
}

async function openSourceDetails(group) {
    const requestId = ++profileRequest;
    marketRequest++;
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
            ${safeExternalUrl(profile.articleUrl) ? `<a class="profile-source-link" href="${escapeHtml(safeExternalUrl(profile.articleUrl))}" target="_blank" rel="noopener noreferrer">Read full article on Wikipedia ↗</a>` : ""}`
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

function rowsFrom(payload, nestedKeys = []) {
    if (Array.isArray(payload)) {
        return payload;
    }
    if (!payload || typeof payload !== "object") {
        return [];
    }
    for (const key of nestedKeys) {
        if (Array.isArray(payload[key])) {
            return payload[key];
        }
    }
    return [];
}

function firstRecord(payload) {
    if (Array.isArray(payload)) {
        return payload[0] || {};
    }
    return payload && typeof payload === "object" ? payload : {};
}

function finiteNumber(value) {
    if (value === null || value === undefined || value === "") {
        return null;
    }
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

function formatMarketNumber(value) {
    const number = finiteNumber(value);
    return number === null ? "Not supplied" : number.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function formatMarketCurrency(value, currency) {
    const number = finiteNumber(value);
    if (number === null) {
        return "Not supplied";
    }
    if (currency && /^[A-Z]{3}$/.test(currency)) {
        try {
            return new Intl.NumberFormat(undefined, {
                style: "currency",
                currency,
                maximumFractionDigits: 2
            }).format(number);
        } catch {
            return `${number.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${currency}`;
        }
    }
    return number.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function marketValue(record, ...keys) {
    for (const key of keys) {
        if (record[key] !== undefined && record[key] !== null && record[key] !== "") {
            return record[key];
        }
    }
    return null;
}

async function searchListedCompanies(query) {
    const status = document.getElementById("market-search-status");
    const resultsContainer = document.getElementById("market-search-results");
    const dataContainer = document.getElementById("market-company-data");
    const cleanedQuery = query.trim();
    if (!cleanedQuery) {
        status.textContent = "Enter a company name or ticker to search.";
        resultsContainer.innerHTML = "";
        dataContainer.innerHTML = "";
        return;
    }

    const requestId = ++marketRequest;
    status.textContent = "Searching FMP for listed-company matches…";
    resultsContainer.innerHTML = "";
    dataContainer.innerHTML = "";
    try {
        const payload = await window.WealthApi.getMarketData("search", { query: cleanedQuery });
        if (requestId !== marketRequest || !sourceDialog.open) {
            return;
        }
        const seen = new Set();
        const candidates = rowsFrom(payload, ["results", "data"]).filter((candidate) => {
            if (!candidate || typeof candidate !== "object") {
                return false;
            }
            const symbol = String(candidate.symbol || "").trim();
            if (!symbol || seen.has(symbol.toUpperCase())) {
                return false;
            }
            seen.add(symbol.toUpperCase());
            return true;
        });
        status.textContent = candidates.length
            ? "Select the exact listed company and verify its ticker."
            : "FMP returned no listed-company matches. This wealth source may be private or unavailable.";
        resultsContainer.innerHTML = candidates.length ? candidates.map((candidate) => {
            const symbol = String(candidate.symbol || "").trim();
            const name = String(candidate.name || candidate.companyName || symbol).trim();
            const exchange = String(candidate.exchangeShortName || candidate.stockExchange || candidate.exchange || "").trim();
            return `<button class="market-candidate" type="button" data-symbol="${escapeHtml(symbol)}" data-company="${escapeHtml(name)}">
                <span><strong>${escapeHtml(name)}</strong><small>${escapeHtml(exchange || "Exchange not supplied")}</small></span>
                <b>${escapeHtml(symbol)}</b>
            </button>`;
        }).join("") : "";
    } catch (error) {
        if (requestId === marketRequest && sourceDialog.open) {
            status.textContent = error.message;
        }
    }
}

async function loadCompanyMarketData(symbol, companyName) {
    const container = document.getElementById("market-company-data");
    if (!container) {
        return;
    }
    const requestId = ++marketRequest;
    container.innerHTML = `<p class="market-status" role="status">Loading FMP market data for ${escapeHtml(symbol)}…</p>`;
    const endpoints = ["quote", "profile", "financials", "history", "news"];
    const responses = await Promise.all(endpoints.map(async (endpoint) => {
        try {
            return { endpoint, payload: await window.WealthApi.getMarketData(endpoint, { symbol }) };
        } catch (error) {
            return { endpoint, error: error.message };
        }
    }));
    if (requestId !== marketRequest || !sourceDialog.open) {
        return;
    }
    const data = Object.fromEntries(responses.map((response) => [response.endpoint, response]));
    container.innerHTML = renderCompanyMarketData(symbol, companyName, data);
}

function marketSection(title, response, content) {
    const body = response.error
        ? `<p class="market-error" role="status">${escapeHtml(response.error)}</p>`
        : content || '<p class="market-empty">FMP returned no data for this section.</p>';
    return `<section class="market-data-card"><h4>${escapeHtml(title)}</h4>${body}</section>`;
}

function renderCompanyMarketData(symbol, companyName, data) {
    const quote = firstRecord(data.quote.payload);
    const profile = firstRecord(data.profile.payload);
    const financial = firstRecord(rowsFrom(data.financials.payload, ["data"]));
    const currency = String(quote.currency || profile.currency || "").toUpperCase();
    const change = finiteNumber(quote.changePercentage);
    const changeText = change === null ? "Change not supplied" : `${change > 0 ? "+" : ""}${change.toFixed(2)}%`;
    const quoteContent = data.quote.error ? "" : `
        <div class="market-quote-main">
            <strong>${escapeHtml(formatMarketCurrency(quote.price, currency))}</strong>
            <span>${escapeHtml(changeText)}</span>
        </div>
        <dl class="market-facts">
            <div><dt>MARKET CAP</dt><dd>${escapeHtml(formatMarketCurrency(quote.marketCap ?? profile.mktCap, currency))}</dd></div>
            <div><dt>SHARES VOLUME</dt><dd>${escapeHtml(formatMarketNumber(quote.volume))}</dd></div>
            <div><dt>EXCHANGE</dt><dd>${escapeHtml(String(quote.exchange || profile.exchange || "Not supplied"))}</dd></div>
        </dl>`;
    const profileUrl = safeExternalUrl(profile.website);
    const profileContent = data.profile.error ? "" : `
        <p class="market-company-meta">${escapeHtml([profile.sector, profile.industry, profile.country].filter(Boolean).join(" · ") || "Company details not supplied")}</p>
        <p>${escapeHtml(String(profile.description || "No company description was supplied by FMP."))}</p>
        ${profile.ceo ? `<p><strong>CEO:</strong> ${escapeHtml(String(profile.ceo))}</p>` : ""}
        ${profileUrl ? `<a href="${escapeHtml(profileUrl)}" target="_blank" rel="noopener noreferrer">Company website ↗</a>` : ""}`;
    const financialContent = data.financials.error ? "" : `
        <p class="market-company-meta">${escapeHtml(String(financial.date || financial.calendarYear || ""))} ${escapeHtml(String(financial.period || ""))}</p>
        <dl class="market-facts">
            <div><dt>REVENUE</dt><dd>${escapeHtml(formatMarketCurrency(financial.revenue, currency))}</dd></div>
            <div><dt>OPERATING INCOME</dt><dd>${escapeHtml(formatMarketCurrency(financial.operatingIncome, currency))}</dd></div>
            <div><dt>NET INCOME</dt><dd>${escapeHtml(formatMarketCurrency(financial.netIncome, currency))}</dd></div>
            <div><dt>DILUTED EPS</dt><dd>${escapeHtml(formatMarketCurrency(financial.epsdiluted ?? financial.eps, currency))}</dd></div>
        </dl>`;
    const historyRows = rowsFrom(data.history.payload, ["historical", "data"])
        .filter((row) => row && typeof row === "object")
        .map((row) => ({ date: String(row.date || ""), close: finiteNumber(row.close) }))
        .filter((row) => row.date && row.close !== null)
        .sort((a, b) => a.date.localeCompare(b.date));
    const historyContent = data.history.error ? "" : renderHistoryChart(historyRows, currency);
    const newsRows = rowsFrom(data.news.payload, ["news", "data"])
        .filter((item) => item && typeof item === "object")
        .slice(0, 5);
    const newsContent = data.news.error ? "" : newsRows.map((item) => {
        const url = safeExternalUrl(item.url || item.link);
        const title = String(item.title || "Untitled news item");
        const source = String(item.site || item.publisher || item.source || "");
        const date = String(item.publishedDate || item.date || "");
        const headline = url
            ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(title)} ↗</a>`
            : escapeHtml(title);
        return `<article class="market-news-item"><h5>${headline}</h5><p>${escapeHtml([source, date].filter(Boolean).join(" · ") || "Source or date not supplied")}</p></article>`;
    }).join("");

    return `<div class="market-selected-company">
        <div class="market-selected-heading"><p class="eyebrow">FMP · ${escapeHtml(symbol)}</p><h4>${escapeHtml(companyName)}</h4></div>
        <p class="market-data-notice">Market data may be delayed. Company metrics are not a measure of an individual’s wealth or investment advice.</p>
        <div class="market-data-grid">
            ${marketSection("Market snapshot", data.quote, quoteContent)}
            ${marketSection("Company profile", data.profile, profileContent)}
            ${marketSection("Recent financial summary", data.financials, financialContent)}
            ${marketSection("One-year historical closing prices", data.history, historyContent)}
            ${marketSection("Latest company news", data.news, newsContent)}
        </div>
        <p class="market-fetched-at">FMP data fetched ${escapeHtml(new Date().toLocaleString())}.</p>
    </div>`;
}

function renderHistoryChart(rows, currency) {
    if (!rows.length) {
        return "";
    }
    const chartRows = rows.length > 260 ? rows.filter((_, index) => index % Math.ceil(rows.length / 260) === 0) : rows;
    const values = chartRows.map((row) => row.close);
    const minimum = Math.min(...values);
    const maximum = Math.max(...values);
    const range = maximum - minimum || 1;
    const points = values.map((value, index) => {
        const x = chartRows.length < 2 ? 300 : (index / (chartRows.length - 1)) * 600;
        const y = 150 - ((value - minimum) / range) * 130;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");
    const first = chartRows[0];
    const last = chartRows[chartRows.length - 1];
    return `<div class="market-chart-wrap">
        <svg class="market-chart" viewBox="0 0 600 170" role="img" aria-label="Historical closing-price chart from ${escapeHtml(first.date)} to ${escapeHtml(last.date)}">
            <line x1="0" y1="150" x2="600" y2="150"></line>
            <polyline points="${points}"></polyline>
        </svg>
        <div class="market-chart-labels"><span>${escapeHtml(first.date)} · ${escapeHtml(formatMarketCurrency(first.close, currency))}</span><span>${escapeHtml(last.date)} · ${escapeHtml(formatMarketCurrency(last.close, currency))}</span></div>
    </div>`;
}

sourceDialogContent.addEventListener("submit", (event) => {
    if (event.target.id !== "market-search-form") {
        return;
    }
    event.preventDefault();
    searchListedCompanies(document.getElementById("market-company-query").value);
});
sourceDialogContent.addEventListener("click", (event) => {
    if (event.target.closest(".dialog-close")) {
        sourceDialog.close();
        return;
    }
    const candidate = event.target.closest(".market-candidate");
    if (candidate) {
        loadCompanyMarketData(candidate.dataset.symbol, candidate.dataset.company);
    }
});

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
