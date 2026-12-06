// ==========================================================================
// MODULE CLASSEMENTS FOOTBALL — football-data.org (API gratuite, 10 req/min)
// ==========================================================================
// La clé API reste sur le serveur Next.js et n'est jamais livrée au navigateur.
// ==========================================================================

const Football = (() => {
    "use strict";

    // ── Compétitions disponibles ─────────────────────────────────────────
    const LEAGUES = [
        { code: "FL1", name: "Ligue 1",          country: "France",    flag: "🇫🇷", color: "#091c3e" },
        { code: "PD",  name: "LaLiga",            country: "Espagne",   flag: "🇪🇸", color: "#ee8707" },
        { code: "PL",  name: "Premier League",   country: "Angleterre", flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", color: "#3d195b" },
        { code: "BL1", name: "Bundesliga",        country: "Allemagne", flag: "🇩🇪", color: "#d20515" },
        { code: "SA",  name: "Serie A",           country: "Italie",    flag: "🇮🇹", color: "#024494" },
        { code: "CL",  name: "Champions League",  country: "Europe",    flag: "🏆", color: "#0b0e1a" }
    ];

    const LEAGUE_LOGOS = {
        FL1: "ligue-1.png",
        PD: "laliga.png",
        PL: "premier-league.png",
        BL1: "bundesliga.png",
        SA: "serie-a.png",
        CL: "champions-league.png"
    };

    function createLeagueMark(league) {
        const mark = document.createElement("span");
        mark.className = "football-league-mark";

        const image = document.createElement("img");
        image.className = "football-league-logo";
        image.src = `/legacy/images/championnats/${LEAGUE_LOGOS[league.code]}`;
        image.alt = "";
        image.loading = "lazy";
        image.decoding = "async";

        const fallback = document.createElement("span");
        fallback.className = "football-tab-flag";
        fallback.textContent = league.flag;

        image.addEventListener("load", () => { fallback.hidden = true; });
        image.addEventListener("error", () => { image.hidden = true; });
        mark.append(image, fallback);
        return mark;
    }

    // ── Fetch standings ──────────────────────────────────────────────────
    async function fetchStandings(code) {
        try {
            const res = await fetch(`/api/football/${encodeURIComponent(code)}`);
            const json = await res.json();

            if (!res.ok) {
                return { error: json.error || `Erreur ${res.status} — impossible de charger le classement.` };
            }
            const standings = parseStandings(json, code);
            return standings;
        } catch {
            return { error: "Connexion impossible — vérifie ta connexion internet." };
        }
    }

    // ── Parse API response ───────────────────────────────────────────────
    function parseStandings(json, code) {
        // Champions League : format ligue unique (depuis 2024-25)
        // Autres : TOTAL standings
        if (!json || !Array.isArray(json.standings)) return { error: "Aucun classement disponible." };
        const standing = json.standings.find(s => s.type === "TOTAL") || json.standings[0];
        if (!standing) return { error: "Aucun classement disponible." };

        return {
            competition: json.competition.name,
            season: json.season,
            table: standing.table.map(row => ({
                pos: row.position,
                team: row.team.shortName || row.team.name,
                crest: row.team.crest,
                played: row.playedGames,
                won: row.won,
                draw: row.draw,
                lost: row.lost,
                gf: row.goalsFor,
                ga: row.goalsAgainst,
                gd: row.goalDifference,
                pts: row.points
            }))
        };
    }

    // ── Render ────────────────────────────────────────────────────────────
    function renderTabs(container) {
        const nav = document.createElement("div");
        nav.className = "football-tabs";

        LEAGUES.forEach((league, i) => {
            const btn = document.createElement("button");
            btn.className = "football-tab";
            btn.type = "button";
            btn.setAttribute("aria-pressed", "false");
            btn.dataset.league = league.code;
            btn.append(createLeagueMark(league));
            const name = document.createElement("span");
            name.className = "football-tab-name";
            name.textContent = league.name;
            btn.append(name);
            btn.style.setProperty("--league-color", league.color);
            btn.addEventListener("click", () => selectLeague(container, league, btn));
            nav.append(btn);
        });

        const tableWrap = document.createElement("div");
        tableWrap.className = "football-table-wrap";
        tableWrap.id = "football-table-wrap";

        const placeholder = document.createElement("p");
        placeholder.className = "football-placeholder";
        placeholder.textContent = "Sélectionne une compétition pour voir le classement";
        tableWrap.append(placeholder);

        container.append(nav, tableWrap);
    }

    // Chaque clic invalide les réponses et la fermeture différée précédentes :
    // seule la dernière compétition choisie peut s'afficher.
    let requestId = 0;
    let closeTimer = null;

    async function selectLeague(container, league, btn) {
        const myRequest = ++requestId;
        window.clearTimeout(closeTimer);

        // Toggle : si déjà actif, on ferme
        const wasActive = btn.getAttribute("aria-pressed") === "true";
        container.querySelectorAll(".football-tab").forEach(t => t.setAttribute("aria-pressed", "false"));

        const wrap = container.querySelector("#football-table-wrap");

        if (wasActive) {
            wrap.classList.remove("is-open");
            closeTimer = window.setTimeout(() => {
                if (myRequest !== requestId) return;
                const placeholder = document.createElement("p");
                placeholder.className = "football-placeholder";
                placeholder.textContent = "Sélectionne une compétition pour voir le classement";
                wrap.replaceChildren(placeholder);
            }, 300);
            return;
        }

        btn.setAttribute("aria-pressed", "true");

        // Loading
        wrap.innerHTML = `<div class="football-loading"><span class="football-spinner"></span> Chargement du classement…</div>`;
        wrap.classList.add("is-open");

        const result = await fetchStandings(league.code);
        if (myRequest !== requestId) return;

        if (result.error) {
            const message = document.createElement("p");
            message.className = "football-error";
            message.textContent = result.error;
            wrap.replaceChildren(message);
            return;
        }

        renderTable(wrap, result, league);
    }

    function renderTable(wrap, data, league) {
        const header = document.createElement("div");
        header.className = "football-header";
        const title = document.createElement("h3");
        title.append(createLeagueMark(league), document.createTextNode(data.competition));
        const season = document.createElement("span");
        season.className = "football-season";
        season.textContent = `Saison ${data.season.startDate?.slice(0, 4) || ""}/${data.season.endDate?.slice(0, 4) || ""}`;
        header.append(title, season);

        const table = document.createElement("table");
        table.className = "football-standings";

        // Thead
        const thead = document.createElement("thead");
        thead.innerHTML = `<tr>
            <th class="col-pos">#</th>
            <th class="col-team">Équipe</th>
            <th class="col-num">MJ</th>
            <th class="col-num">V</th>
            <th class="col-num">N</th>
            <th class="col-num">D</th>
            <th class="col-num hide-mobile">BP</th>
            <th class="col-num hide-mobile">BC</th>
            <th class="col-num hide-mobile">Diff</th>
            <th class="col-pts">Pts</th>
        </tr>`;
        table.append(thead);

        // Tbody
        const tbody = document.createElement("tbody");
        const zones = zonesFor(league.code, data.table.length);
        data.table.forEach(row => {
            const tr = document.createElement("tr");
            // Zones de classement propres à chaque compétition
            const zone = zones.find((candidate) => candidate.test(row.pos));
            if (zone) tr.classList.add(`zone-${zone.cls}`);

            const gdSign = row.gd > 0 ? "+" : "";

            const cell = (className, value) => {
                const td = document.createElement("td");
                td.className = className;
                td.textContent = String(value ?? "");
                return td;
            };

            const posCell = document.createElement("td");
            posCell.className = "col-pos";
            const badge = document.createElement("span");
            badge.className = "pos-badge";
            badge.textContent = String(row.pos ?? "");
            posCell.append(badge);

            const teamCell = document.createElement("td");
            teamCell.className = "col-team";
            if (typeof row.crest === "string" && /^https:\/\//.test(row.crest)) {
                const crest = document.createElement("img");
                crest.className = "team-crest";
                crest.src = row.crest;
                crest.alt = "";
                crest.loading = "lazy";
                crest.decoding = "async";
                crest.addEventListener("error", () => { crest.style.display = "none"; });
                teamCell.append(crest);
            }
            const teamName = document.createElement("span");
            teamName.textContent = String(row.team ?? "");
            teamCell.append(teamName);

            const ptsCell = document.createElement("td");
            ptsCell.className = "col-pts";
            const pts = document.createElement("strong");
            pts.textContent = String(row.pts ?? "");
            ptsCell.append(pts);

            tr.append(
                posCell,
                teamCell,
                cell("col-num", row.played),
                cell("col-num", row.won),
                cell("col-num", row.draw),
                cell("col-num", row.lost),
                cell("col-num hide-mobile", row.gf),
                cell("col-num hide-mobile", row.ga),
                cell("col-num hide-mobile", `${gdSign}${row.gd}`),
                ptsCell
            );
            tbody.append(tr);
        });
        table.append(tbody);

        // Légende
        const legend = document.createElement("div");
        legend.className = "football-legend";
        zones.forEach((zone) => {
            const dot = document.createElement("span");
            dot.className = `legend-dot ${zone.cls}`;
            legend.append(dot, document.createTextNode(` ${zone.label} `));
        });

        wrap.replaceChildren(header, table, legend);
    }

    // Zones de qualification / relégation. Championnats : 4 premiers en Ligue des
    // Champions, 5e en Ligue Europa, 3 derniers relégués (ou barragistes en France
    // et en Allemagne). Ligue des Champions : phase de ligue à 36 équipes.
    function zonesFor(code, size) {
        if (code === "CL") {
            return [
                { cls: "ucl", label: "Huitièmes de finale", test: (pos) => pos <= 8 },
                { cls: "uel", label: "Barrages", test: (pos) => pos > 8 && pos <= 24 },
                { cls: "rel", label: "Éliminé", test: (pos) => pos > 24 }
            ];
        }
        const relegationLabel = code === "FL1" || code === "BL1" ? "Relégation / barrage" : "Relégation";
        return [
            { cls: "ucl", label: "Ligue des Champions", test: (pos) => pos <= 4 },
            { cls: "uel", label: "Ligue Europa", test: (pos) => pos === 5 },
            { cls: "rel", label: relegationLabel, test: (pos) => pos > size - 3 }
        ];
    }

    // ── Init : injecte la section seulement sur la page sports ────────────
    function init() {
        const urlParams = new URLSearchParams(window.location.search);
        const cat = urlParams.get("cat");
        if (cat !== "sports") return;

        // Cherche ou crée le conteneur
        let section = document.getElementById("football-section");
        if (!section) {
            section = document.createElement("section");
            section.id = "football-section";
            section.className = "football-section";
            section.innerHTML = `
                <div class="section-heading">
                    <div>
                        <p class="sur-titre">En direct des championnats</p>
                        <h2 class="section-title-header">Classements football</h2>
                    </div>
                </div>
            `;

            const tablesContainer = document.createElement("div");
            tablesContainer.className = "football-container";
            section.append(tablesContainer);

            // Insère avant la section "Derniers articles"
            const latestArticles = document.querySelector(".latest-articles");
            if (latestArticles) {
                latestArticles.parentNode.insertBefore(section, latestArticles);
            } else {
                document.querySelector(".container")?.append(section);
            }
        }

        renderTabs(section.querySelector(".football-container"));
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

    return { init, fetchStandings, LEAGUES };
})();