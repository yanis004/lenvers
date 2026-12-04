// Fil d'info « En ce moment » : derniers titres des flux suivis, mis à jour
// automatiquement toutes les 2 minutes tant que l'onglet est visible.
(() => {
    const ticker = document.getElementById("live-ticker");
    const track = document.getElementById("ticker-track");
    if (!ticker || !track) return;

    const REFRESH_MS = 2 * 60 * 1000;
    const HOT_MS = 30 * 60 * 1000;
    const timeFormat = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
    const seenLinks = new Set();
    let lastFetch = 0;
    let firstLoad = true;

    function label(publishedAt) {
        if (!publishedAt) return "";
        const age = Date.now() - Date.parse(publishedAt);
        if (age < 60 * 1000) return "À l’instant";
        if (age < 60 * 60 * 1000) return `Il y a ${Math.round(age / 60000)} min`;
        return timeFormat.format(new Date(publishedAt));
    }

    function buildItem(item, isNew) {
        const li = document.createElement("li");
        li.className = "ticker-item";
        const isHot = item.publishedAt && Date.now() - Date.parse(item.publishedAt) < HOT_MS;
        li.classList.toggle("is-hot", Boolean(isHot));
        li.classList.toggle("is-new", isNew);
        const link = document.createElement("a");
        link.href = item.link;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        const time = document.createElement("time");
        if (item.publishedAt) time.dateTime = item.publishedAt;
        time.textContent = label(item.publishedAt);
        const source = document.createElement("span");
        source.className = "ticker-source";
        source.textContent = item.source;
        const title = document.createElement("span");
        title.className = "ticker-title";
        title.textContent = item.title;
        link.append(time, source, title);
        link.setAttribute("aria-label", `${item.title} — ${item.source}, ${time.textContent} (nouvel onglet)`);
        li.append(link);
        return li;
    }

    function render(items) {
        if (!items.length) {
            ticker.hidden = true;
            return;
        }
        const fresh = items.map((item) => {
            const isNew = !firstLoad && !seenLinks.has(item.link);
            seenLinks.add(item.link);
            return buildItem(item, isNew);
        });
        // La liste est doublée (copie masquée aux lecteurs d'écran) pour un défilement continu.
        const copy = fresh.map((li) => {
            const clone = li.cloneNode(true);
            clone.setAttribute("aria-hidden", "true");
            clone.querySelector("a").tabIndex = -1;
            return clone;
        });
        track.replaceChildren(...fresh, ...copy);
        // Le bandeau doit être affiché avant de mesurer sa largeur.
        ticker.hidden = false;
        // Vitesse constante (~55 px/s) quelle que soit la longueur du fil.
        const distance = track.scrollWidth / 2;
        track.style.setProperty("--ticker-duration", `${Math.max(20, Math.round(distance / 55))}s`);
        firstLoad = false;
    }

    async function refresh() {
        lastFetch = Date.now();
        try {
            const response = await fetch("/api/live-feed", { cache: "no-store" });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.error || `Fil d’info indisponible (${response.status}).`);
            const items = Array.isArray(result.items) ? result.items : [];
            await new Promise((resolve) => (window.requestIdleCallback ? window.requestIdleCallback(resolve, { timeout: 1500 }) : window.setTimeout(resolve, 200)));
            render(items);
            // Partagé avec la colonne « Le fil » de l'accueil sur ordinateur (vitrine.js).
            window.lenversLiveFeed = items;
            window.dispatchEvent(new CustomEvent("lenvers:live-feed", { detail: items }));
        } catch (error) {
            console.warn("Fil d’info indisponible.", error);
            if (!track.children.length) ticker.hidden = true;
        }
    }

    refresh();
    window.setInterval(() => {
        if (document.visibilityState === "visible") refresh();
    }, REFRESH_MS);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && Date.now() - lastFetch > REFRESH_MS) refresh();
    });
})();
