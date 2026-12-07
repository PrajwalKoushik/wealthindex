window.WealthApi = (() => {
    async function requestJson(url, options = {}) {
        const response = await fetch(url, {
            cache: "no-store",
            ...options,
            headers: { Accept: "application/json", ...(options.headers || {}) }
        });
        const payload = response.status === 204 ? null : await response.json().catch(() => null);
        if (!response.ok) {
            throw new Error(payload?.error || `Request failed (${response.status}).`);
        }
        return payload;
    }

    function getRanking() {
        return requestJson("/api/billionaires");
    }

    function getProfile(name, includeAge = true) {
        return requestJson(`/api/profile?name=${encodeURIComponent(name)}&includeAge=${includeAge}`);
    }

    function getMarketData(endpoint, parameters = {}) {
        const supportedEndpoints = ["search", "quote", "profile", "financials", "history", "news"];
        if (!supportedEndpoints.includes(endpoint)) {
            throw new Error("Unsupported market data request.");
        }
        const query = new URLSearchParams(parameters);
        return requestJson(`/api/market/${endpoint}?${query}`);
    }

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, (character) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]);
    }

    function formatWorth(value) {
        return `$${Number(value).toLocaleString("en-US", { maximumFractionDigits: 1 })}B`;
    }

    function formatTotal(value) {
        if (value >= 1000) {
            return `$${(value / 1000).toLocaleString("en-US", { maximumFractionDigits: 2 })}T`;
        }
        return formatWorth(value);
    }

    function displayValue(value) {
        return value && value.trim() ? value : "Not supplied";
    }

    function formatTimestamp(value) {
        const date = new Date(value);
        return Number.isNaN(date.getTime())
            ? "Unavailable"
            : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    }

    return {
        requestJson,
        getRanking,
        getProfile,
        getMarketData,
        escapeHtml,
        formatWorth,
        formatTotal,
        displayValue,
        formatTimestamp
    };
})();
