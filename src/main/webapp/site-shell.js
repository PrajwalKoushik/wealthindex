"use strict";

const links = [
    { key: "home", href: "/", label: "Home" },
    { key: "rankings", href: "/rankings.html", label: "Rankings" },
    { key: "sources", href: "/wealth-sources.html", label: "Wealth Sources" },
    { key: "countries", href: "/countries.html", label: "Countries" },
    { key: "insights", href: "/insights.html", label: "Insights" },
    { key: "about", href: "/about.html", label: "About" }
];

class SiteHeader extends HTMLElement {
    connectedCallback() {
        const active = this.getAttribute("active");
        const source = { href: "https://www.forbes.com/billionaires/", label: "Forbes source" };
        this.innerHTML = `
            <header class="site-header">
                <a class="brand" href="/" aria-label="Wealth Index home">
                    <span class="brand-mark" aria-hidden="true">W</span>
                    <span>WEALTH<span class="brand-light">INDEX</span></span>
                </a>
                <button class="nav-toggle" type="button" aria-expanded="false" aria-label="Open navigation">Menu</button>
                <nav class="main-nav" aria-label="Main navigation">
                    ${links.map(({ key, href, label }) => `
                        <a href="${href}"${key === active ? ' class="active" aria-current="page"' : ""}>${label}</a>
                    `).join("")}
                </nav>
                <a class="header-link" href="${source.href}" target="_blank" rel="noopener noreferrer">
                    ${source.label} <span aria-hidden="true">&nearr;</span>
                </a>
            </header>
        `;
        const toggle = this.querySelector(".nav-toggle");
        const nav = this.querySelector(".main-nav");
        toggle.addEventListener("click", () => {
            const expanded = toggle.getAttribute("aria-expanded") === "true";
            toggle.setAttribute("aria-expanded", String(!expanded));
            nav.classList.toggle("nav-open", !expanded);
        });
    }
}

class SiteFooter extends HTMLElement {
    connectedCallback() {
        this.innerHTML = `
            <footer class="site-footer">
                <a class="brand footer-brand" href="/">WEALTH<span class="brand-light">INDEX</span></a>
                <span>Data sources: Forbes, Wikipedia, and Wikidata.</span>
                <a href="#top">Back to top &uarr;</a>
            </footer>
        `;
    }
}

customElements.define("site-header", SiteHeader);
customElements.define("site-footer", SiteFooter);
