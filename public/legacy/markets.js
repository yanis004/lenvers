// ==========================================================================
// MODULE BOURSE — rubrique Économie (cours fournis par Twelve Data)
// ==========================================================================
// La clé API reste sur le serveur (/api/markets) et n'est jamais livrée au navigateur.
// ==========================================================================

(() => {
    "use strict";

    const params = new URLSearchParams(window.location.search);
    if (params.get("cat") !== "economie") return;

    const priceFormat = (value, symbol) => new Intl.NumberFormat("fr-FR", {
        minimumFractionDigits: symbol === "EUR/USD" ? 4 : 2,
        maximumFractionDigits: symbol === "EUR/USD" ? 4 : 2
    }).format(value);
    const percentFormat = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "always" });
    const timeFormat = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
    const currencySymbol = { EUR: "€", USD: "$", GBP: "£" };

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const countObserver = "IntersectionObserver" in window && !reduceMotion
        ? new IntersectionObserver((entries) => entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            countObserver.unobserve(entry.target);
            entry.target._countUp?.();
        }), { threshold: 0.4 })
        : null;

    function countUp(element, target, format) {
        if (!countObserver || !Number.isFinite(target)) return;
        const finalText = element.textContent;
        element._countUp = () => {
            const start = performance.now();
            const from = target * 0.985;
            const step = (now) => {
                const progress = Math.min(1, (now - start) / 900);
                const eased = 1 - Math.pow(1 - progress, 3);
                element.textContent = progress < 1 ? format(from + (target - from) * eased) : finalText;
                if (progress < 1) requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
        };
        countObserver.observe(element);
    }

    function buildSection() {
        const section = document.createElement("section");
        section.id = "markets-section";
        section.className = "markets-section";
        section.setAttribute("aria-labelledby", "markets-title");
        section.innerHTML = `
            <div class="section-heading">
                <div>
                    <p class="sur-titre">Les marchés en ce moment</p>
                    <h2 class="section-title-header" id="markets-title">Bourse</h2>
                </div>
                <button class="markets-refresh" type="button" aria-label="Actualiser les cours">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>
                </button>
            </div>
            <div class="markets-grid" aria-live="polite" aria-busy="true"></div>
            <p class="markets-note"></p>
        `;
        const anchor = document.querySelector(".latest-articles");
        if (anchor) anchor.parentNode.insertBefore(section, anchor);
        else document.querySelector("main")?.append(section);
        return section;
    }

    function skeleton(grid) {
        grid.replaceChildren(...Array.from({ length: 6 }, () => {
            const card = document.createElement("div");
            card.className = "market-card is-loading";
            card.innerHTML = '<span class="market-skel"></span><span class="market-skel is-wide"></span><span class="market-skel"></span>';
            return card;
        }));
    }

    function renderQuote(quote) {
        const card = document.createElement("article");
        const direction = quote.percentChange > 0 ? "up" : quote.percentChange < 0 ? "down" : "flat";
        card.className = `market-card is-${direction}`;

        const head = document.createElement("div");
        head.className = "market-head";
        const name = document.createElement("h3");
        name.className = "market-name";
        name.textContent = quote.label;
        const kind = document.createElement("span");
        kind.className = "market-kind";
        kind.textContent = quote.kind;
        head.append(name, kind);

        const price = document.createElement("p");
        price.className = "market-price";
        const unit = quote.symbol === "EUR/USD" ? "" : currencySymbol[quote.currency] || quote.currency || "";
        price.textContent = `${priceFormat(quote.price, quote.symbol)}${unit && quote.symbol !== "FCHI" ? ` ${unit}` : ""}`;
        // Le cours « monte » jusqu'à sa valeur quand la carte apparaît à l'écran.
        countUp(price, quote.price, (value) => `${priceFormat(value, quote.symbol)}${unit && quote.symbol !== "FCHI" ? ` ${unit}` : ""}`);

        const foot = document.createElement("div");
        foot.className = "market-foot";
        const change = document.createElement("span");
        change.className = "market-change";
        if (quote.percentChange === null) {
            change.textContent = "—";
        } else {
            const arrow = direction === "up" ? "▲" : direction === "down" ? "▼" : "■";
            change.textContent = `${arrow} ${percentFormat.format(quote.percentChange)} %`;
            change.setAttribute("aria-label", `${direction === "up" ? "En hausse" : direction === "down" ? "En baisse" : "Stable"} de ${percentFormat.format(Math.abs(quote.percentChange))} % sur la séance`);
        }
        const state = document.createElement("span");
        state.className = `market-state${quote.isMarketOpen ? " is-open" : ""}`;
        state.textContent = quote.isMarketOpen ? "Ouvert" : "Fermé";
        foot.append(change, state);

        card.append(head, price, foot);
        return card;
    }

    async function load(section, { force = false } = {}) {
        const grid = section.querySelector(".markets-grid");
        const note = section.querySelector(".markets-note");
        const refresh = section.querySelector(".markets-refresh");
        grid.setAttribute("aria-busy", "true");
        refresh.disabled = true;
        if (!grid.children.length || force) skeleton(grid);
        try {
            const response = await fetch("/api/markets", force ? { cache: "reload" } : {});
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || "Les cours de bourse sont momentanément indisponibles.");
            grid.replaceChildren(...data.quotes.map(renderQuote));
            const updated = data.updatedAt ? timeFormat.format(new Date(data.updatedAt)) : null;
            note.textContent = `Variation sur la séance${updated ? ` · mis à jour à ${updated}` : ""} · données ${data.source || "Twelve Data"}, actualisées toutes les 15 minutes, parfois en différé.`;
            section.classList.remove("is-error");
        } catch (error) {
            const empty = document.createElement("p");
            empty.className = "markets-empty";
            empty.textContent = error.message;
            grid.replaceChildren(empty);
            note.textContent = "";
            section.classList.add("is-error");
        } finally {
            grid.setAttribute("aria-busy", "false");
            refresh.disabled = false;
        }
    }

    function init() {
        const section = document.getElementById("markets-section") || buildSection();
        section.querySelector(".markets-refresh").addEventListener("click", () => load(section, { force: true }));
        load(section);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
})();
