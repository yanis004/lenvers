// Page « introuvable » (erreur 404) : adresse demandée, recherche pré-remplie avec les mots du lien,
// l'article le plus proche s'il y en a un, les rubriques et les derniers articles.
(() => {
    const path = (() => {
        try {
            return decodeURIComponent(location.pathname);
        } catch {
            return location.pathname;
        }
    })();
    const isThisPage = /\/introuvable\.html$/i.test(path);

    // Page servie hors du dossier /legacy/ (balise <base>) : les liens « #… » (lien d'évitement)
    // doivent rester sur cette page au lieu d'ouvrir /legacy/#….
    if (document.querySelector("base[href]")) {
        document.addEventListener("click", (event) => {
            const link = event.target.closest?.("a[href]");
            const raw = link?.getAttribute("href") || "";
            if (!raw.startsWith("#")) return;
            event.preventDefault();
            const target = raw.length > 1 ? document.getElementById(raw.slice(1)) : null;
            if (!target) return;
            target.scrollIntoView();
            if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
            target.focus({ preventScroll: true });
        }, true);
    }

    // Adresse demandée, telle qu'elle apparaît (raccourcie si elle est très longue).
    const pathLine = document.getElementById("nf-path");
    if (pathLine && !isThisPage) {
        const shown = (path + location.search).replace(/^\/legacy\//, "/");
        pathLine.textContent = shown.length > 70 ? `${shown.slice(0, 67)}…` : shown;
        pathLine.hidden = false;
    }

    // Les mots du lien (« metro-lille-ligne-1.html » → « metro lille ligne 1 »).
    const IGNORED = new Set(["legacy", "html", "htm", "php", "index", "article", "articles", "page", "www", "amp",
        "le", "la", "les", "de", "du", "des", "un", "une", "et", "en", "au", "aux", "l", "d", "a"]);
    const fold = (text) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const slugParam = new URLSearchParams(location.search).get("slug") || "";
    const words = fold(`${path} ${slugParam}`)
        .replace(/\.[a-z0-9]{2,5}$/, "")
        .split(/[^a-z0-9]+/)
        .filter((word) => word.length > 1 && !IGNORED.has(word) && !/^\d+$/.test(word));
    const input = document.getElementById("nf-search-input");
    if (input && words.length && !isThisPage) input.value = words.slice(0, 6).join(" ");

    const showRubriques = () => {
        const nav = document.getElementById("nf-rubriques");
        if (!nav || typeof mediaData === "undefined") return;
        const links = Object.entries(mediaData)
            .filter(([, rubrique]) => rubrique?.titre)
            .map(([key, rubrique]) => {
                const link = document.createElement("a");
                link.className = "nf-rubrique";
                link.dataset.cat = key;
                link.href = `rubrique.html?cat=${encodeURIComponent(key)}`;
                link.textContent = rubrique.titre;
                return link;
            });
        if (!links.length) return;
        nav.replaceChildren(...links);
        nav.hidden = false;
    };

    // Article le plus proche : au moins deux mots du lien retrouvés dans son adresse, et la moitié d'entre eux.
    const bestGuess = () => {
        if (words.length < 2 || typeof homeArticles === "undefined") return null;
        let best = null;
        homeArticles.forEach((article) => {
            if (!article?.slug) return;
            const parts = new Set(article.slug.split("-"));
            const found = words.filter((word) => parts.has(word)).length;
            const score = found / words.length;
            if (found >= 2 && score >= 0.5 && (!best || score > best.score)) best = { article, score };
        });
        return best?.article || null;
    };

    const fill = () => {
        showRubriques();
        if (typeof createMiniCard !== "function" || typeof latestArticles !== "function") return;
        const guess = isThisPage ? null : bestGuess();
        if (guess) {
            const box = document.getElementById("nf-guess-card");
            const card = createMiniCard(guess);
            if (guess.categoryKey) card.dataset.cat = guess.categoryKey;
            box.replaceChildren(card);
            document.getElementById("nf-guess").hidden = false;
        }
        const latest = latestArticles(3, guess ? [guess.slug] : []);
        if (latest.length) {
            document.getElementById("nf-latest-grid").replaceChildren(...latest.map((article) => {
                const card = createMiniCard(article);
                if (article.categoryKey) card.dataset.cat = article.categoryKey;
                return card;
            }));
            document.getElementById("nf-latest").hidden = false;
        }
    };

    if (window.siteDataReady) window.siteDataReady.then(fill, fill);
    else fill();
})();
