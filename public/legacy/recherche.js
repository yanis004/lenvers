// Page de résultats de recherche : titre, chapô et texte complet des articles,
// filtre par rubrique, insensible aux accents et à la casse.
(() => {
    const form = document.getElementById("search-page-form");
    const input = document.getElementById("search-page-input");
    const filters = document.getElementById("search-filters");
    const count = document.getElementById("search-count");
    const grid = document.getElementById("search-results");
    if (!form || !input || !grid) return;

    const params = new URLSearchParams(window.location.search);
    input.value = params.get("q") || "";
    let activeCategory = params.get("cat") || "";
    let index = [];

    // Période (« quand ») et ordre (« tri ») : gardés dans l'adresse, comme la rubrique.
    const WHEN = [["", "Toutes les dates"], ["jour", "Aujourd’hui"], ["7j", "7 jours"], ["30j", "30 jours"]];
    const SORTS = [["", "Pertinence"], ["recent", "Plus récents"]];
    let activeWhen = WHEN.some(([key]) => key && key === params.get("quand")) ? params.get("quand") : "";
    let sortBy = params.get("tri") === "recent" ? "recent" : "";
    const tools = document.createElement("div");
    tools.className = "search-tools";
    tools.hidden = true;
    const dateGroup = Object.assign(document.createElement("div"), { className: "search-dates" });
    dateGroup.setAttribute("role", "group");
    dateGroup.setAttribute("aria-label", "Filtrer par date");
    const sortGroup = Object.assign(document.createElement("div"), { className: "search-sort" });
    sortGroup.setAttribute("role", "group");
    sortGroup.setAttribute("aria-label", "Trier les résultats");
    tools.append(dateGroup, sortGroup);
    (filters || form).after(tools);

    const withinWhen = (entry, when = activeWhen) => {
        if (!when) return true;
        const time = Date.parse(entry.dateISO);
        if (!time) return false;
        if (when === "jour") return parisDayNumber(new Date(time)) === parisDayNumber(new Date());
        return Date.now() - time <= (when === "7j" ? 7 : 30) * 86400000;
    };

    // Repli caractère par caractère : les positions restent alignées avec le texte d'origine.
    // Mémorisé : chaque caractère n'est replié qu'une fois (le texte complet en compte des centaines de milliers).
    const foldCache = new Map();
    const foldChar = (char) => {
        const known = foldCache.get(char);
        if (known !== undefined) return known;
        const value = foldCharOnce(char);
        foldCache.set(char, value);
        return value;
    };
    const foldCharOnce = (char) => {
        const folded = char.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr");
        return folded.length === 1 ? folded : char;
    };
    const fold = (text) => String(text ?? "").split("").map(foldChar).join("");

    const buildIndex = () => {
        const seen = new Set();
        const list = [];
        const add = (article, categoryKey, categoryTitle) => {
            const slug = article.slug || slugifyArticle(article.titre || "");
            if (!slug || seen.has(slug)) return;
            seen.add(slug);
            const body = (article.sections || [])
                .flatMap((section) => [section.titre, ...(section.paragraphes || [])])
                .filter(Boolean)
                .join(" ")
                .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1");
            const category = mediaData[categoryKey];
            list.push({
                slug,
                titre: article.titre || "",
                desc: article.desc || "",
                body,
                categoryKey: categoryKey || "",
                categorie: article.categorie || categoryTitle || category?.titre || "",
                image: article.image || category?.image || "",
                fallbackImage: category?.image || "",
                alt: article.alt || "",
                dateISO: article.dateISO || article.date || "",
                updatedAt: article.updatedAt || "",
                foldedTitle: fold(article.titre),
                foldedDesc: fold(article.desc),
                foldedBody: fold(body)
            });
        };
        homeArticles.forEach((article) => add(article, article.categoryKey, article.categoryTitle));
        Object.entries(mediaData).forEach(([key, category]) => {
            (category.articles || []).forEach((article) => add(article, key, category.titre));
        });
        index = list;
    };

    const highlight = (text, terms) => {
        const fragment = document.createDocumentFragment();
        const haystack = fold(text);
        const ranges = [];
        terms.forEach((term) => {
            let found = haystack.indexOf(term);
            while (found !== -1) {
                ranges.push([found, found + term.length]);
                found = haystack.indexOf(term, found + term.length);
            }
        });
        ranges.sort((a, b) => a[0] - b[0]);
        let position = 0;
        ranges.forEach(([start, end]) => {
            if (start < position) return;
            if (start > position) fragment.append(text.slice(position, start));
            const mark = document.createElement("mark");
            mark.textContent = text.slice(start, end);
            fragment.append(mark);
            position = end;
        });
        if (position < text.length) fragment.append(text.slice(position));
        return fragment;
    };

    // Extrait du texte autour du premier mot trouvé, quand il n'est ni dans le titre ni dans le chapô.
    const snippet = (entry, terms) => {
        const term = terms.find((item) => entry.foldedBody.includes(item));
        if (!term) return "";
        const at = entry.foldedBody.indexOf(term);
        let start = Math.max(0, at - 90);
        let end = Math.min(entry.body.length, at + term.length + 140);
        if (start > 0) start = entry.body.indexOf(" ", start) + 1 || start;
        if (end < entry.body.length) end = entry.body.lastIndexOf(" ", end) > at ? entry.body.lastIndexOf(" ", end) : end;
        return `${start > 0 ? "…" : ""}${entry.body.slice(start, end).trim()}${end < entry.body.length ? "…" : ""}`;
    };

    const search = (query) => {
        const terms = fold(query).split(/\s+/).filter((term) => term.length > 1 || /\d/.test(term));
        if (!terms.length) return { terms, results: [] };
        const results = index
            .filter((entry) => terms.every((term) =>
                entry.foldedTitle.includes(term) || entry.foldedDesc.includes(term) || entry.foldedBody.includes(term)))
            .map((entry) => {
                let score = 0;
                terms.forEach((term) => {
                    if (entry.foldedTitle.includes(term)) score += 10;
                    if (entry.foldedDesc.includes(term)) score += 4;
                    if (entry.foldedBody.includes(term)) score += 1;
                });
                return { entry, score };
            })
            .sort((a, b) => b.score - a.score
                || (Date.parse(b.entry.dateISO) || 0) - (Date.parse(a.entry.dateISO) || 0))
            .map((item) => item.entry);
        return { terms, results };
    };

    const createCard = (entry, terms) => {
        const card = document.createElement("article");
        card.className = "home-article-card search-card";
        if (entry.categoryKey) card.dataset.cat = entry.categoryKey;
        const link = document.createElement("a");
        link.className = "home-article-link";
        link.href = `article.html?slug=${encodeURIComponent(entry.slug)}`;
        const image = document.createElement("img");
        image.src = articleImageUrl(entry, 800);
        image.alt = entry.alt;
        image.loading = "lazy";
        image.decoding = "async";
        image.addEventListener("error", () => {
            if (entry.fallbackImage && image.src !== entry.fallbackImage) image.src = entry.fallbackImage;
        });

        const copy = document.createElement("div");
        copy.className = "home-article-copy";
        const tags = document.createElement("p");
        tags.className = "article-tags";
        const category = document.createElement("span");
        category.className = "tag-category";
        category.textContent = entry.categorie;
        tags.append(category);
        if (isNewSinceLastVisit(entry.dateISO)) tags.prepend(createNewBadge());

        const heading = document.createElement("h2");
        heading.append(highlight(entry.titre, terms));
        const desc = document.createElement("p");
        desc.className = "home-article-desc";
        const inHeader = terms.every((term) => entry.foldedTitle.includes(term) || entry.foldedDesc.includes(term));
        const extract = inHeader ? "" : snippet(entry, terms);
        desc.append(highlight(extract || entry.desc, terms));
        if (extract) desc.classList.add("is-extract");

        copy.append(tags, heading, desc);
        const when = relativeTime(entry.dateISO);
        if (when) {
            const meta = document.createElement("p");
            meta.className = "home-article-meta";
            const time = document.createElement("time");
            time.dateTime = entry.dateISO;
            time.textContent = when;
            meta.append(time);
            copy.append(meta);
        }
        link.append(image, copy);
        card.append(link);
        return card;
    };

    const render = () => {
        const query = input.value.trim();
        const { terms, results } = search(query);
        const url = new URL(window.location.href);
        if (query) url.searchParams.set("q", query); else url.searchParams.delete("q");
        if (activeCategory) url.searchParams.set("cat", activeCategory); else url.searchParams.delete("cat");
        if (activeWhen) url.searchParams.set("quand", activeWhen); else url.searchParams.delete("quand");
        if (sortBy) url.searchParams.set("tri", sortBy); else url.searchParams.delete("tri");
        window.history.replaceState(null, "", url);
        document.title = query ? `« ${query} » — Recherche — L’envers` : "Recherche — L’envers";

        // Filtres : seulement les rubriques présentes dans les résultats (sur la période choisie),
        // avec leur nombre et la couleur de la rubrique.
        const dated = results.filter((entry) => withinWhen(entry));
        const counts = new Map();
        dated.forEach((entry) => counts.set(entry.categoryKey, (counts.get(entry.categoryKey) || 0) + 1));
        if (activeCategory && !counts.has(activeCategory)) activeCategory = "";
        filters.replaceChildren();
        if (counts.size > 1) {
            const chips = [["", "Tout", dated.length], ...[...counts.entries()]
                .filter(([key]) => key)
                .map(([key, total]) => [key, mediaData[key]?.titre || dated.find((entry) => entry.categoryKey === key)?.categorie || key, total])];
            chips.forEach(([key, label, total]) => {
                const chip = document.createElement("button");
                chip.type = "button";
                chip.className = "search-chip";
                if (key) chip.dataset.cat = key;
                chip.setAttribute("aria-pressed", String(key === activeCategory));
                chip.append(label, Object.assign(document.createElement("span"), { textContent: String(total) }));
                chip.addEventListener("click", () => {
                    activeCategory = key;
                    render();
                });
                filters.append(chip);
            });
        }

        // Période et ordre : affichés dès qu'il y a des résultats. Chaque période indique son nombre
        // d'articles (dans la rubrique choisie) ; une période vide reste visible mais grisée.
        tools.hidden = !results.length;
        const inCategory = activeCategory ? results.filter((entry) => entry.categoryKey === activeCategory) : results;
        dateGroup.replaceChildren(...WHEN.map(([key, label]) => {
            const total = inCategory.filter((entry) => withinWhen(entry, key)).length;
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "search-chip is-date";
            chip.setAttribute("aria-pressed", String(key === activeWhen));
            chip.disabled = !total && key !== activeWhen;
            chip.append(label);
            if (key) chip.append(Object.assign(document.createElement("span"), { textContent: String(total) }));
            chip.addEventListener("click", () => {
                activeWhen = key;
                render();
            });
            return chip;
        }));
        sortGroup.replaceChildren(...SORTS.map(([key, label]) => {
            const option = document.createElement("button");
            option.type = "button";
            option.className = "search-sort-option";
            option.textContent = label;
            option.setAttribute("aria-pressed", String(key === sortBy));
            option.addEventListener("click", () => {
                sortBy = key;
                render();
            });
            return option;
        }));
        sortGroup.style.setProperty("--sort-index", String(sortBy ? 1 : 0));

        let shown = activeCategory ? dated.filter((entry) => entry.categoryKey === activeCategory) : dated;
        if (sortBy === "recent") {
            shown = [...shown].sort((a, b) => (Date.parse(b.dateISO) || 0) - (Date.parse(a.dateISO) || 0));
        }
        grid.replaceChildren(...shown.slice(0, 60).map((entry) => createCard(entry, terms)));
        grid.classList.toggle("is-empty", !shown.length);
        // Rubriques proposées quand il n'y a rien à afficher.
        const rubriqueChips = Object.entries(mediaData).map(([key, category]) => ({ label: category.titre, href: `rubrique.html?cat=${key}` }));
        if (!query) {
            count.textContent = "";
            grid.replaceChildren(createEmptyState({
                icon: "search",
                title: "Que cherchez-vous ?",
                text: "Un sujet, un lieu, un nom… La recherche fouille aussi le texte des articles.",
                chips: rubriqueChips,
                suggestions: latestArticles(4),
                suggestionsTitle: "Les derniers articles"
            }));
        } else if (!terms.length) {
            count.textContent = "Ajoute au moins deux lettres.";
        } else if (!results.length) {
            count.textContent = "";
            grid.replaceChildren(createEmptyState({
                icon: "search",
                title: `Aucun résultat pour « ${query} »`,
                text: "Vérifie l’orthographe, essaie un mot plus court ou plus général, ou explore une rubrique.",
                actions: [{ label: "Effacer la recherche", primary: true, onClick: () => { input.value = ""; render(); input.focus(); } }],
                chips: rubriqueChips,
                suggestions: latestArticles(4)
            }));
        } else if (!shown.length) {
            count.textContent = "";
            const period = activeWhen === "jour" ? "aujourd’hui" : `ces ${activeWhen === "7j" ? 7 : 30} derniers jours`;
            grid.replaceChildren(createEmptyState({
                icon: "search",
                title: `Rien sur « ${query} » ${period}`,
                text: `${results.length} article${results.length > 1 ? "s plus anciens parlent" : " plus ancien parle"} de ce sujet.`,
                actions: [{ label: "Voir toutes les dates", primary: true, onClick: () => { activeWhen = ""; render(); } }]
            }));
        } else {
            count.textContent = `${shown.length} article${shown.length > 1 ? "s" : ""} pour « ${query} »${shown.length > 60 ? " (60 premiers affichés)" : ""}`;
        }
        if (typeof window.decorateSavedArticleCards === "function") window.decorateSavedArticleCards();
    };

    let timer = 0;
    input.addEventListener("input", () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(render, 160);
    });
    form.addEventListener("submit", (event) => {
        event.preventDefault();
        window.clearTimeout(timer);
        render();
        input.blur();
    });

    window.siteDataReady.then(async () => {
        buildIndex();
        render();
        if (!input.value) input.focus();
        // Données « légères » (sans le texte des articles) : on charge le texte complet, puis on relance
        // la recherche pour qu'elle fouille aussi l'intérieur des articles.
        if (window.lenversDataIsLight && typeof window.lenversFullData === "function") {
            try {
                await window.lenversFullData();
                buildIndex();
                render();
            } catch (error) {
                console.warn("Recherche : texte complet des articles indisponible, titres et résumés seulement.", error);
            }
        }
    });
})();
