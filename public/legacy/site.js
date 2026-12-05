(() => {
    // Retour haptique : défini dans theme.js (chargé en premier, utilisé aussi par l'intro du logo).
    if (typeof window.lenversHaptic !== "function") window.lenversHaptic = () => false;

    // ── Rubriques suivies : mémorisées sur l'appareil (comme « Mes lectures », sans compte) ──
    const FOLLOW_KEY = "lenvers.follow";
    const readFollowed = () => {
        try {
            const list = JSON.parse(localStorage.getItem(FOLLOW_KEY) || "[]");
            return Array.isArray(list) ? list.filter((key) => typeof key === "string") : [];
        } catch {
            return [];
        }
    };
    window.lenversFollow = {
        list: readFollowed,
        has: (key) => readFollowed().includes(key),
        toggle(key) {
            const list = readFollowed();
            const following = !list.includes(key);
            const next = following ? [...list, key] : list.filter((item) => item !== key);
            try {
                localStorage.setItem(FOLLOW_KEY, JSON.stringify(next));
            } catch {
                window.lenversToast?.("Impossible de mémoriser ce choix sur cet appareil (navigation privée ?).");
                return list.includes(key);
            }
            window.lenversHaptic(following ? [10, 40, 14] : 10);
            document.dispatchEvent(new CustomEvent("lenvers:follow-changed", { detail: { key, following, list: next } }));
            return following;
        }
    };

    // ── Photos : apparition en fondu une fois chargées (plus de cadre qui se remplit par morceaux) ──
    const prepareImage = (image) => {
        if (image.dataset.fade === "off" || image.closest("header, .site-footer, footer, .menu-panel, .radio-bar")) return;
        if (image.complete && image.naturalWidth > 0) return;
        image.classList.add("is-loading-img");
        image.classList.remove("is-loaded-img");
        const done = () => {
            image.classList.remove("is-loading-img");
            image.classList.add("is-loaded-img");
        };
        image.addEventListener("load", done, { once: true });
        // Une photo cassée ne doit jamais rester invisible : le repli de la rubrique prend le relais.
        image.addEventListener("error", () => image.classList.remove("is-loading-img"), { once: true });
    };
    // Filet de sécurité : si la version allégée d'une photo échoue, on affiche la photo d'origine.
    document.addEventListener("error", (event) => {
        const image = event.target;
        if (!(image instanceof HTMLImageElement) || image.dataset.fallbackDone) return;
        // Dernier recours : la photo d'origine est refusée aussi (site source qui bloque) →
        // photo de la rubrique plutôt qu'une image cassée.
        if (image.dataset.originalTried) {
            image.dataset.fallbackDone = "1";
            const article = typeof homeArticles !== "undefined"
                ? homeArticles.find((item) => item.slug === image.dataset.originalTried) : null;
            const backup = article && typeof mediaData !== "undefined" ? mediaData[article.categoryKey]?.image : "";
            if (backup) image.src = backup;
            else image.classList.add("is-missing-img");
            return;
        }
        const match = image.src.match(/\/api\/img\/([^/]+)\//);
        if (!match || typeof homeArticles === "undefined") return;
        const slug = decodeURIComponent(match[1]);
        const article = homeArticles.find((item) => item.slug === slug);
        if (!article?.image) return;
        image.dataset.originalTried = slug;
        image.src = article.image;
    }, true);
    document.querySelectorAll("img").forEach(prepareImage);
    new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            if (mutation.type === "attributes") {
                prepareImage(mutation.target);
                return;
            }
            mutation.addedNodes.forEach((node) => {
                if (node.nodeType !== 1) return;
                if (node.tagName === "IMG") prepareImage(node);
                else node.querySelectorAll?.("img").forEach(prepareImage);
            });
        });
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });

    // Toutes les rubriques connues (y compris Planète), dans l'ordre des données.
    let categories = Object.entries(mediaData).map(([key, category]) => ({ key, label: category.titre }));

    const menuPanel = document.getElementById("menu-panel");
    const menuButton = document.querySelector(".menu-btn");
    const searchPanel = document.getElementById("search-panel");
    const searchButton = document.querySelector(".search-toggle");

    function renderMainNavigation() {
        const nav = document.querySelector(".main-nav");
        if (!nav) return;
        const homeLink = nav.querySelector('a[href="index.html"]');
        nav.replaceChildren();
        if (homeLink) nav.append(homeLink);
        const currentCategory = new URLSearchParams(window.location.search).get("cat");
        Object.entries(mediaData).forEach(([key, category]) => {
            const link = document.createElement("a");
            link.href = `rubrique.html?cat=${encodeURIComponent(key)}`;
            link.textContent = category.titre;
            if (currentCategory === key) link.classList.add("active");
            nav.append(link);
        });
        // Les jeux du jour, après les rubriques.
        const games = document.createElement("a");
        games.href = "jeux.html";
        games.className = "nav-games";
        games.textContent = "Jeux";
        if (location.pathname.endsWith("/jeux.html")) games.classList.add("active");
        nav.append(games);
        // Mesure à la prochaine image : pas de calcul de mise en page forcé pendant le chargement.
        window.requestAnimationFrame(centerActiveRubric);
    }

    // Ruban des rubriques sur mobile : la rubrique ouverte est ramenée au centre.
    function centerActiveRubric() {
        const nav = document.querySelector(".main-nav");
        const active = nav?.querySelector("a.active");
        if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return;
        nav.scrollLeft = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
    }
    window.addEventListener("load", centerActiveRubric);

    window.addEventListener("lenvers:data-loaded", renderMainNavigation);
    renderMainNavigation();

    // Le menu plein écran se referme avec la même animation de rideau qu'à l'ouverture :
    // on le garde affiché le temps de l'animation, puis on le masque vraiment.
    const closingDelays = new WeakMap();

    function setPanel(panel, button, isOpen) {
        button.setAttribute("aria-expanded", String(isOpen));
        if (panel.classList.contains("menu-panel")) {
            document.documentElement.classList.toggle("menu-open", isOpen);
        }

        const pending = closingDelays.get(panel);
        if (pending) {
            window.clearTimeout(pending);
            closingDelays.delete(panel);
        }
        panel.classList.remove("is-closing");

        if (isOpen) {
            panel.hidden = false;
            return;
        }

        const animated = panel.classList.contains("menu-panel")
            && !panel.hidden
            && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        if (!animated) {
            panel.hidden = true;
            return;
        }

        panel.classList.add("is-closing");
        closingDelays.set(panel, window.setTimeout(() => {
            panel.classList.remove("is-closing");
            panel.hidden = true;
            closingDelays.delete(panel);
        }, 420));
    }

    // Bouton « Installer l’application », affiché dans le menu quand le téléphone le permet.
    const installButton = document.createElement("button");
    installButton.type = "button";
    installButton.className = "menu-link-aside menu-install";
    installButton.textContent = "Installer l’application";
    installButton.hidden = true;

    // Bouton « Activer les alertes » (notifications push), lui aussi dans le menu.
    const alertsButton = document.createElement("button");
    alertsButton.type = "button";
    alertsButton.className = "menu-link-aside menu-install menu-alerts";
    alertsButton.textContent = "Activer les alertes";
    alertsButton.hidden = true;

    if (menuPanel && menuButton) {
        const menu = document.createElement("nav");
        menu.className = "menu-links";
        menu.setAttribute("aria-label", "Toutes les rubriques");
        categories.forEach(({ key, label }) => {
            const link = document.createElement("a");
            link.href = `rubrique.html?cat=${encodeURIComponent(key)}`;
            link.textContent = label;
            menu.append(link);
        });

        // Accès aux articles mis de côté, détaché des rubriques
        const gamesLink = document.createElement("a");
        gamesLink.href = "jeux.html";
        // « JƎUX » : en grand comme les rubriques, le E retourné comme dans le logo.
        gamesLink.className = "menu-games";
        gamesLink.setAttribute("aria-label", "Jeux");
        [["J", false], ["E", true], ["U", false], ["X", false]].forEach(([letter, flipped]) => {
            const span = document.createElement("span");
            span.textContent = letter;
            span.setAttribute("aria-hidden", "true");
            if (flipped) span.className = "is-flipped";
            gamesLink.append(span);
        });
        const savedLink = document.createElement("a");
        savedLink.href = "lectures.html";
        savedLink.className = "menu-link-aside";
        savedLink.textContent = "Mes lectures";
        menu.append(gamesLink);
        menu.append(savedLink);
        const aboutLink = document.createElement("a");
        aboutLink.href = "qui-sommes-nous.html";
        aboutLink.className = "menu-link-aside";
        aboutLink.textContent = "Qui sommes-nous";
        const readerLink = document.createElement("a");
        readerLink.href = "/reader-access?next=%2Flegacy%2Flectures.html";
        readerLink.className = "menu-link-aside";
        readerLink.textContent = "Synchroniser mes lectures";
        menu.append(readerLink);
        menu.append(aboutLink, installButton, alertsButton);

        // Lecteur connecté : le lien de synchronisation devient « Se déconnecter ».
        Promise.resolve(window.savedArticlesReady).then(() => {
            if (typeof savedArticles === "undefined" || !savedArticles.isAccountSynced?.()) return;
            readerLink.textContent = "Se déconnecter";
            readerLink.href = "#";
            readerLink.addEventListener("click", async (event) => {
                event.preventDefault();
                readerLink.textContent = "Déconnexion…";
                try {
                    const response = await fetch("/api/auth/signout", { method: "POST" });
                    if (!response.ok) throw new Error(`Déconnexion impossible (${response.status}).`);
                    window.location.reload();
                } catch (error) {
                    console.error("Impossible de se déconnecter.", error);
                    readerLink.textContent = "Se déconnecter";
                }
            });
        });

        menuPanel.querySelector(".menu-links").replaceWith(menu);

        window.addEventListener("lenvers:data-loaded", () => {
            categories = Object.entries(mediaData).map(([key, category]) => ({ key, label: category.titre }));
            menu.replaceChildren();
            categories.forEach(({ key, label }) => {
                const link = document.createElement("a");
                link.href = `rubrique.html?cat=${encodeURIComponent(key)}`;
                link.textContent = label;
                menu.append(link);
            });
            menu.append(gamesLink);
            menu.append(savedLink);
            menu.append(readerLink);
            menu.append(aboutLink, installButton, alertsButton);
        });

        menuButton.addEventListener("click", () => {
            const isOpen = menuPanel.hidden;
            setPanel(menuPanel, menuButton, isOpen);
            if (isOpen && searchPanel && searchButton) setPanel(searchPanel, searchButton, false);
        });
        menuPanel.querySelector(".panel-close").addEventListener("click", () => {
            setPanel(menuPanel, menuButton, false);
            menuButton.focus();
        });
        menuPanel.addEventListener("click", (event) => {
            if (event.target.closest("a")) setPanel(menuPanel, menuButton, false);
        });
    }

    if (searchPanel && searchButton) {
        const form = searchPanel.querySelector(".site-search");
        const input = searchPanel.querySelector("#site-search-input");
        const results = searchPanel.querySelector(".search-results");
        const articles = [];
        const seen = new Set();

        // Recherche insensible aux accents et à la casse : « societe » trouve « Société ».
        // Le repli se fait caractère par caractère pour garder les positions alignées
        // avec le texte d'origine (utile pour le surlignage).
        const foldCache = new Map();
        const foldChar = (char) => {
            let folded = foldCache.get(char);
            if (folded === undefined) {
                const plain = char.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr");
                folded = plain.length === 1 ? plain : char;
                foldCache.set(char, folded);
            }
            return folded;
        };
        const fold = (text) => String(text ?? "").split("").map(foldChar).join("");

        const addArticle = (article, label, rubrique) => {
            const slug = article.slug || slugifyArticle(article.titre);
            if (seen.has(slug)) return;
            seen.add(slug);
            const entry = { ...article, slug, categorie: article.categorie || label, rubrique: rubrique || "" };
            entry.searchText = fold(`${entry.titre} ${entry.desc} ${entry.categorie} ${entry.rubrique}`);
            entry.titleText = fold(entry.titre);
            entry.bodyText = fold((entry.sections || []).flatMap((section) => [section.titre, ...(section.paragraphes || [])]).join(" "));
            articles.push(entry);
        };
        const buildIndex = () => {
            articles.length = 0;
            seen.clear();
            homeArticles.forEach((article) => {
                const rubrique = mediaData[article.categoryKey]?.titre || article.categoryTitle || "";
                addArticle(article, article.categorie, rubrique);
            });
            Object.values(mediaData).forEach((category) => {
                (category.articles || []).forEach((article) => addArticle(article, category.titre, category.titre));
            });
        };
        buildIndex();

        // Index de recherche actif, mis à jour à chaque frappe
        let activeIndex = -1;
        // Vrai quand la personne a choisi un résultat aux flèches : Entrée l'ouvre.
        // Sinon, Entrée mène à la page de résultats complète.
        let userPicked = false;
        const fullResultsUrl = () => `recherche.html?q=${encodeURIComponent(input.value.trim())}`;

        // Surligne les occurrences de la recherche sans jamais injecter de HTML :
        // le texte est découpé puis réassemblé en nœuds de texte et en <mark>.
        const highlight = (text, query) => {
            const fragment = document.createDocumentFragment();
            const haystack = fold(text);
            let position = 0;
            let found = haystack.indexOf(query);
            while (found !== -1) {
                if (found > position) {
                    fragment.append(text.slice(position, found));
                }
                const mark = document.createElement("mark");
                mark.textContent = text.slice(found, found + query.length);
                fragment.append(mark);
                position = found + query.length;
                found = haystack.indexOf(query, position);
            }
            if (position < text.length) fragment.append(text.slice(position));
            return fragment;
        };

        const setActive = (index) => {
            const items = [...results.querySelectorAll("li > a")];
            if (items.length === 0) {
                activeIndex = -1;
                return;
            }
            activeIndex = (index + items.length) % items.length;
            items.forEach((item, position) => {
                const isActive = position === activeIndex;
                item.classList.toggle("is-active", isActive);
                if (isActive) {
                    item.scrollIntoView({ block: "nearest" });
                    input.setAttribute("aria-activedescendant", item.id);
                }
            });
        };

        const updateResults = () => {
            const query = fold(input.value.trim());
            results.replaceChildren();
            activeIndex = -1;
            input.removeAttribute("aria-activedescendant");
            const recent = !query;
            const allMatches = recent
                ? articles.slice().sort((a, b) => (Date.parse(b.dateISO || b.date) || 0) - (Date.parse(a.dateISO || a.date) || 0))
                : articles
                    .filter((article) => article.searchText.includes(query) || article.bodyText.includes(query))
                    .sort((a, b) => Number(b.titleText.includes(query)) - Number(a.titleText.includes(query)));
            const matches = allMatches.slice(0, recent ? 6 : 8);
            if (recent) {
                const label = document.createElement("li");
                label.className = "search-section-label";
                label.textContent = "Derniers articles";
                results.append(label);
            }
            userPicked = false;
            if (matches.length === 0) {
                const empty = document.createElement("li");
                empty.className = "search-empty";
                empty.textContent = "Aucun titre ne correspond. ";
                const deep = document.createElement("a");
                deep.href = fullResultsUrl();
                deep.textContent = "Chercher dans le texte des articles";
                empty.append(deep);
                results.append(empty);
                return;
            }
            matches.forEach((article, index) => {
                const item = document.createElement("li");
                const link = document.createElement("a");
                const category = document.createElement("span");
                const title = document.createElement("strong");
                link.href = `article.html?slug=${encodeURIComponent(article.slug)}`;
                link.id = `search-result-${index}`;
                category.textContent = article.categorie;
                if (query) title.append(highlight(article.titre, query));
                else title.textContent = article.titre;
                const thumb = document.createElement("img");
                thumb.className = "search-thumb";
                thumb.alt = "";
                thumb.loading = "lazy";
                thumb.src = typeof articleImageUrl === "function" ? articleImageUrl(article, 400) : (article.image || "");
                thumb.addEventListener("error", () => thumb.remove(), { once: true });
                const text = document.createElement("span");
                text.className = "search-text";
                const when = typeof relativeTime === "function" ? relativeTime(article.dateISO || article.date) : "";
                category.textContent = when ? `${article.categorie} · ${when}` : article.categorie;
                text.append(category, title);
                link.append(thumb, text);
                link.addEventListener("pointerenter", () => setActive(index));
                item.append(link);
                results.append(item);
            });
            if (recent) return;
            const allItem = document.createElement("li");
            allItem.className = "search-all";
            const allLink = document.createElement("a");
            allLink.href = fullResultsUrl();
            allLink.textContent = `Voir tous les résultats${allMatches.length > matches.length ? ` (${allMatches.length})` : ""} →`;
            allItem.append(allLink);
            results.append(allItem);
        };

        // Bouton « Annuler » (téléphone) pour fermer la recherche.
        const cancelSearch = document.createElement("button");
        cancelSearch.type = "button";
        cancelSearch.className = "search-cancel";
        cancelSearch.textContent = "Annuler";
        cancelSearch.addEventListener("click", () => setPanel(searchPanel, searchButton, false));
        searchPanel.querySelector(".search-field")?.append(cancelSearch);

        // Clic sur le fond flouté : fermeture.
        searchPanel.addEventListener("click", (event) => {
            if (event.target === searchPanel) setPanel(searchPanel, searchButton, false);
        });

        window.addEventListener("lenvers:data-loaded", () => {
            buildIndex();
            updateResults();
        });
        // Page « légère » : le texte des articles est chargé dès qu'on ouvre la recherche,
        // pour chercher aussi dedans (les titres et résumés sont déjà là).
        const loadFullText = () => {
            if (!window.lenversDataIsLight) return;
            window.lenversFullData?.().then(() => { buildIndex(); updateResults(); }).catch(() => { /* titres et résumés seulement */ });
        };
        input.addEventListener("focus", loadFullText);
        input.addEventListener("input", loadFullText, { once: true });
        searchButton.addEventListener("click", loadFullText);
        document.addEventListener("keydown", (event) => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") loadFullText();
        });

        // Le panneau s'ouvre juste sous l'en-tête, quelle que soit la position
        // de défilement (le bandeau du haut disparaît quand on fait défiler).
        const placeSearchPanel = () => {
            const header = document.querySelector(".main-header");
            if (!header) return;
            const bottom = Math.max(0, Math.round(header.getBoundingClientRect().bottom));
            searchPanel.style.top = `${bottom}px`;
            searchPanel.style.maxHeight = `calc(100dvh - ${bottom}px)`;
        };
        window.addEventListener("resize", () => { if (!searchPanel.hidden) placeSearchPanel(); });
        window.addEventListener("scroll", () => { if (!searchPanel.hidden) placeSearchPanel(); }, { passive: true });

        const openSearch = () => {
            placeSearchPanel();
            setPanel(searchPanel, searchButton, true);
            if (menuPanel && menuButton) setPanel(menuPanel, menuButton, false);
            input.focus();
            input.select();
            // Échap vide le champ sans déclencher « input » : on resynchronise la liste.
            updateResults();
        };

        searchButton.addEventListener("click", () => {
            if (searchPanel.hidden) openSearch();
            else setPanel(searchPanel, searchButton, false);
        });
        input.addEventListener("input", updateResults);

        // Flèches pour parcourir les résultats, entrée pour ouvrir celui qui est actif
        input.addEventListener("keydown", (event) => {
            const items = [...results.querySelectorAll("li > a")];
            if (event.key === "ArrowDown") {
                event.preventDefault();
                userPicked = true;
                setActive(activeIndex + 1);
            } else if (event.key === "ArrowUp") {
                event.preventDefault();
                userPicked = true;
                setActive(activeIndex - 1);
            } else if (event.key === "Enter" && input.value.trim()) {
                event.preventDefault();
                (window.lenversGo || ((url) => { window.location.href = url; }))(userPicked && items[activeIndex] ? items[activeIndex].href : fullResultsUrl());
            }
        });

        form.addEventListener("submit", (event) => {
            event.preventDefault();
            if (!input.value.trim()) return;
            (window.lenversGo || ((url) => { window.location.href = url; }))(fullResultsUrl());
        });

        // La touche « / » ouvre la recherche depuis n'importe où, comme sur les
        // sites de documentation. On l'ignore si l'utilisateur est déjà en train
        // de saisir du texte ailleurs.
        document.addEventListener("keydown", (event) => {
            const commandK = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
            if (commandK) {
                event.preventDefault();
                if (searchPanel.hidden) openSearch();
                else setPanel(searchPanel, searchButton, false);
                return;
            }
            if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
            const target = event.target;
            if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
                || target instanceof HTMLSelectElement || target.isContentEditable) return;
            event.preventDefault();
            openSearch();
        });
    }

    document.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        if (menuPanel && !menuPanel.hidden) {
            setPanel(menuPanel, menuButton, false);
            menuButton.focus();
        }
        if (searchPanel && !searchPanel.hidden) {
            setPanel(searchPanel, searchButton, false);
            searchButton.focus();
            const searchInput = searchPanel.querySelector("#site-search-input");
            if (searchInput) {
                searchInput.value = "";
                searchInput.dispatchEvent(new Event("input"));
            }
        }
    });

    const formatDate = new Intl.DateTimeFormat("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Europe/Paris"
    });
    const isoDateFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" });

    function updateDateDisplay() {
        const now = new Date();
        const dateText = formatDate.format(now);
        const capitalised = dateText.charAt(0).toLocaleUpperCase("fr-FR") + dateText.slice(1);
        const element = document.getElementById("masthead-date");
        if (element) {
            element.textContent = capitalised;
            element.dateTime = isoDateFormat.format(now);
        }
        const year = document.getElementById("copyright-year");
        if (year) year.textContent = String(now.getFullYear());
    }
    updateDateDisplay();

    // Pied de page « affiche » : le logo L'ENVƎЯS en très grand, sur toute la largeur, tout en bas.
    // Décoratif (masqué aux lecteurs d'écran) ; une seule fois, sur le dernier pied de page de la page.
    // Accueil : dans la bande bleue du bas (celle des liens), pour former un seul bloc avec elle.
    const siteFooter = [...document.querySelectorAll("body > footer")].pop();
    if (siteFooter && !siteFooter.querySelector(".footer-poster")) {
        const poster = document.createElement("div");
        poster.className = "footer-poster";
        poster.setAttribute("aria-hidden", "true");
        poster.innerHTML = '<span class="footer-poster-line">L’actualité qui retourne la tête</span><span class="footer-poster-logo"></span>';
        (siteFooter.querySelector(":scope > .footer-bottom") || siteFooter).append(poster);
    }
    // Recalculée chaque minute : la date (et l'année en pied de page) reste juste
    // même si la page reste ouverte à cheval sur minuit, sans recharger quoi que ce soit.
    window.setInterval(updateDateDisplay, 60 * 1000);

    const weatherLabel = document.getElementById("weather-label");
    const weatherIcon = document.querySelector(".weather-icon");
    const fallbackLocation = { name: "Lille", latitude: 50.6292, longitude: 3.0573 };
    const weatherDescriptions = {
        0: ["Ensoleillé", "☀"], 1: ["Peu nuageux", "🌤"], 2: ["Partiellement nuageux", "⛅"],
        3: ["Nuageux", "☁"], 45: ["Brouillard", "≋"], 48: ["Brouillard givrant", "≋"],
        51: ["Bruine légère", "☂"], 53: ["Bruine", "☂"], 55: ["Bruine dense", "☂"],
        61: ["Pluie faible", "☂"], 63: ["Pluie", "☂"], 65: ["Forte pluie", "☂"],
        71: ["Neige faible", "❄"], 73: ["Neige", "❄"], 75: ["Forte neige", "❄"],
        80: ["Averses", "☂"], 81: ["Averses", "☂"], 82: ["Fortes averses", "☂"],
        95: ["Orage", "⚡"], 96: ["Orage et grêle", "⚡"], 99: ["Orage et grêle", "⚡"]
    };

    async function resolveLocationName(latitude, longitude) {
        try {
            const endpoint = new URL("https://api.bigdatacloud.net/data/reverse-geocode-client");
            endpoint.search = new URLSearchParams({
                latitude: String(latitude),
                longitude: String(longitude),
                localityLanguage: "fr"
            });
            const response = await fetch(endpoint, { signal: AbortSignal.timeout(5000) });
            if (!response.ok) throw new Error(`Reverse geocoding returned ${response.status}`);
            const result = await response.json();
            return result.city || result.locality || result.principalSubdivision || "Votre position";
        } catch {
            return "Votre position";
        }
    }

    function locateVisitor() {
        return new Promise((resolve) => {
            if (!("geolocation" in navigator)) {
                resolve(fallbackLocation);
                return;
            }
            navigator.geolocation.getCurrentPosition(
                async (position) => {
                    const { latitude, longitude } = position.coords;
                    const name = await resolveLocationName(latitude, longitude);
                    resolve({ name, latitude, longitude });
                },
                () => resolve(fallbackLocation),
                { timeout: 6000, maximumAge: 10 * 60 * 1000 }
            );
        });
    }

    async function updateWeather(location) {
        if (!weatherLabel || !weatherIcon) return;
        const endpoint = new URL("https://api.open-meteo.com/v1/forecast");
        endpoint.search = new URLSearchParams({
            latitude: String(location.latitude),
            longitude: String(location.longitude),
            current: "temperature_2m,weather_code",
            timezone: "Europe/Paris"
        });
        try {
            const response = await fetch(endpoint, { signal: AbortSignal.timeout(7000) });
            if (!response.ok) throw new Error(`Open-Meteo returned ${response.status}`);
            const result = await response.json();
            const current = result.current;
            if (!current || !Number.isFinite(current.temperature_2m)) {
                throw new Error("Open-Meteo returned incomplete weather data");
            }
            const [description, icon] = weatherDescriptions[current.weather_code] || ["Conditions actuelles", "◌"];
            weatherIcon.textContent = icon;
            weatherLabel.textContent = `${location.name} · ${Math.round(current.temperature_2m)}°C · ${description}`;
            weatherLabel.title = "Données météo actuelles fournies par Open-Meteo";
        } catch (error) {
            weatherIcon.textContent = "◌";
            weatherLabel.textContent = `Météo de ${location.name} indisponible`;
            weatherLabel.title = error instanceof Error ? error.message : "Erreur météo inconnue";
        }
    }

    // Météo de Lille par défaut : on ne demande la position que si le visiteur clique
    // (ou s'il l'a déjà autorisée une fois), pour ne pas l'interrompre à son arrivée.
    if (weatherLabel && weatherIcon) {
        let currentLocation = fallbackLocation;
        const refresh = (location) => {
            currentLocation = location;
            updateWeather(location);
        };
        window.setInterval(() => updateWeather(currentLocation), 30 * 60 * 1000);

        (async () => {
            try {
                const permission = await navigator.permissions?.query({ name: "geolocation" });
                if (permission?.state === "granted") {
                    refresh(await locateVisitor());
                    return;
                }
            } catch { /* API des permissions indisponible : météo de Lille */ }
            refresh(fallbackLocation);
        })();

        const weatherBox = document.getElementById("weather");
        if (weatherBox) {
            weatherBox.setAttribute("role", "button");
            weatherBox.tabIndex = 0;
            weatherBox.title = "Afficher la météo de ma position";
            weatherBox.classList.add("is-clickable");
            const askLocation = async () => {
                weatherLabel.textContent = "Localisation…";
                refresh(await locateVisitor());
            };
            weatherBox.addEventListener("click", askLocation);
            weatherBox.addEventListener("keydown", (event) => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    askLocation();
                }
            });
        }
    }

    const newsletterForm = document.getElementById("newsletter-form");
    const newsletterStatus = document.getElementById("newsletter-status");
    if (newsletterForm && newsletterStatus) {
        newsletterForm.addEventListener("submit", async (event) => {
            event.preventDefault();
            const button = newsletterForm.querySelector("button[type='submit']");
            const emailInput = newsletterForm.elements.email;
            newsletterStatus.classList.remove("is-error", "is-success");
            newsletterStatus.textContent = "Inscription en cours…";
            button.disabled = true;
            try {
                const response = await fetch("/api/newsletter", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        email: emailInput.value,
                        website: newsletterForm.elements.website?.value || "",
                        source: "accueil"
                    })
                });
                const result = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(result.error || "L’inscription a échoué. Réessaie dans un instant.");
                newsletterStatus.textContent = result.message;
                newsletterStatus.classList.add("is-success");
                window.lenversConfetti?.();
                newsletterForm.reset();
            } catch (error) {
                newsletterStatus.textContent = error.message === "Failed to fetch"
                    ? "Connexion impossible. Vérifie ta connexion internet."
                    : error.message;
                newsletterStatus.classList.add("is-error");
            } finally {
                button.disabled = false;
            }
        });
    }

    // ── Application installable (PWA) ──
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
        window.addEventListener("load", () => {
            navigator.serviceWorker.register("/sw.js").catch((error) => console.warn("Mode hors connexion indisponible.", error));
        });
    }

    const isInstalled = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    const isAppleMobile = /iphone|ipad|ipod/i.test(navigator.userAgent)
        || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    let installPrompt = null;

    // Le bouton du menu reste visible partout (sauf dans l'appli installée) : il ouvre le guide d'installation.
    function updateInstallButton() {
        installButton.hidden = isInstalled;
    }
    // Pour le guide (experience.js) : état et installation directe quand le navigateur la propose.
    window.lenversInstall = {
        installed: () => isInstalled,
        canPrompt: () => Boolean(installPrompt),
        prompt: async () => {
            if (!installPrompt) return false;
            await installPrompt.prompt();
            const choice = await installPrompt.userChoice;
            installPrompt = null;
            updateInstallButton();
            return choice?.outcome === "accepted";
        }
    };

    window.addEventListener("beforeinstallprompt", (event) => {
        event.preventDefault();
        installPrompt = event;
        updateInstallButton();
    });
    window.addEventListener("appinstalled", () => {
        installPrompt = null;
        installButton.hidden = true;
    });

    function showAppleInstallHelp() {
        let dialog = document.getElementById("install-help");
        if (!dialog) {
            dialog = document.createElement("dialog");
            dialog.id = "install-help";
            dialog.className = "install-help";
            dialog.innerHTML = `
                <img src="images/icons/icon-192.png" alt="" width="64" height="64">
                <h2>Installer L’envers</h2>
                <ol>
                    <li>Touche le bouton <strong>Partager</strong> <span class="install-share" aria-hidden="true">⬆︎</span> en bas de Safari.</li>
                    <li>Choisis <strong>« Sur l’écran d’accueil »</strong>.</li>
                    <li>Touche <strong>Ajouter</strong> : L’envers apparaît avec tes applis.</li>
                </ol>
                <button class="btn-abonner" type="button">J’ai compris</button>`;
            dialog.querySelector("button").addEventListener("click", () => dialog.close());
            dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
            document.body.append(dialog);
        }
        dialog.showModal();
    }

    // ── Alertes (notifications push) ──
    // iPhone/iPad : uniquement depuis l'application installée (exigence d'Apple, iOS 16.4+).
    const pushSupported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
        && (location.protocol === "https:" || location.hostname === "localhost");
    const toast = (message, kind = "") => {
        let box = document.querySelector(".site-toast");
        if (!box) {
            box = document.createElement("div");
            box.className = "site-toast";
            box.setAttribute("role", "status");
            box.setAttribute("aria-live", "polite");
            document.body.append(box);
        }
        box.textContent = message;
        box.dataset.kind = kind;
        box.classList.remove("is-visible");
        void box.offsetWidth;
        box.classList.add("is-visible");
        window.clearTimeout(box._timer);
        box._timer = window.setTimeout(() => box.classList.remove("is-visible"), 4200);
    };
    window.lenversToast = toast;
    const keyToBytes = (base64) => {
        const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
        return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
    };
    const currentSubscription = async () => {
        if (!pushSupported) return null;
        const registration = await navigator.serviceWorker.ready;
        return registration.pushManager.getSubscription();
    };
    const lenversPush = {
        // « unsupported », « needs-install » (iPhone hors appli), « blocked », « on », « off »
        async state() {
            if (!pushSupported) return isAppleMobile && !isInstalled ? "needs-install" : "unsupported";
            if (Notification.permission === "denied") return "blocked";
            return (await currentSubscription()) ? "on" : "off";
        },
        async enable() {
            const permission = await Notification.requestPermission();
            if (permission !== "granted") {
                throw new Error(permission === "denied"
                    ? "Les notifications sont bloquées pour ce site : autorise-les dans les réglages du navigateur."
                    : "Autorisation non accordée.");
            }
            const keyResponse = await fetch("/api/push/key");
            const keyResult = await keyResponse.json().catch(() => ({}));
            if (!keyResponse.ok) throw new Error(keyResult.error || "Les alertes ne sont pas disponibles.");
            const registration = await navigator.serviceWorker.ready;
            const subscription = await registration.pushManager.getSubscription()
                || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(keyResult.publicKey) });
            const response = await fetch("/api/push/subscribe", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                // Les rubriques suivies accompagnent l'abonnement : alerte à chaque nouvel article de ces rubriques.
                body: JSON.stringify({ subscription: subscription.toJSON(), topics: window.lenversFollow?.list() || [] })
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                // Pas enregistré côté serveur : on retire aussi l'abonnement local pour rester cohérent.
                await subscription.unsubscribe().catch(() => {});
                throw new Error(result.error || "Activation impossible. Réessaie dans un instant.");
            }
            return result.message;
        },
        async disable() {
            const subscription = await currentSubscription();
            if (!subscription) return "Alertes désactivées.";
            await fetch("/api/push/subscribe", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ endpoint: subscription.endpoint })
            }).catch(() => {});
            await subscription.unsubscribe();
            return "Alertes désactivées sur cet appareil.";
        },
        async toggle() {
            const state = await this.state();
            if (state === "needs-install") {
                showAppleInstallHelp();
                return state;
            }
            try {
                if (state === "on") toast(await this.disable());
                else toast(await this.enable(), "success");
            } catch (error) {
                toast(error.message, "error");
            }
            window.dispatchEvent(new CustomEvent("lenvers:push-changed"));
            return this.state();
        }
    };
    window.lenversPush = lenversPush;

    // Rubrique suivie ou délaissée : l'abonnement aux alertes (s'il existe) est mis à jour.
    document.addEventListener("lenvers:follow-changed", async () => {
        try {
            const subscription = await currentSubscription();
            if (!subscription) return;
            await fetch("/api/push/subscribe", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ subscription: subscription.toJSON(), topics: window.lenversFollow.list(), sync: true })
            });
        } catch { /* hors ligne : la prochaine modification resynchronisera */ }
    });

    const updateAlertsButton = async () => {
        const state = await lenversPush.state().catch(() => "unsupported");
        alertsButton.hidden = state === "unsupported";
        alertsButton.dataset.state = state;
        alertsButton.textContent = state === "on" ? "Alertes activées · désactiver"
            : state === "blocked" ? "Alertes bloquées par le navigateur"
            : state === "needs-install" ? "Activer les alertes (appli)"
            : "Activer les alertes";
        alertsButton.disabled = state === "blocked";
    };
    alertsButton.addEventListener("click", async () => {
        alertsButton.disabled = true;
        await lenversPush.toggle();
        alertsButton.disabled = false;
        updateAlertsButton();
    });
    window.addEventListener("lenvers:push-changed", updateAlertsButton);
    updateAlertsButton();

    installButton.addEventListener("click", async () => {
        // Guide détaillé (iPhone, Android, ordinateur) ; l'installation directe y est proposée si possible.
        if (typeof window.lenversInstallGuide === "function") {
            if (menuPanel && !menuPanel.hidden) menuButton?.click();
            window.lenversInstallGuide();
            return;
        }
        if (installPrompt) {
            try {
                await installPrompt.prompt();
                await installPrompt.userChoice;
                installPrompt = null;
                updateInstallButton();
                return;
            } catch (error) {
                // Fenêtre refusée par le navigateur : on garde le bouton, et on guide sur iPhone.
                console.warn("Installation non proposée par le navigateur.", error);
                if (!isAppleMobile) return;
            }
        }
        if (isAppleMobile) showAppleInstallHelp();
    });
    updateInstallButton();

    // Retour en haut : une seule pastille flottante, créée ici pour toutes les pages.
    const backToTop = document.createElement("button");
    backToTop.type = "button";
    backToTop.className = "btn-up";
    backToTop.setAttribute("aria-label", "Revenir en haut de la page");
    backToTop.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="19" x2="12" y2="5"></line><polyline points="5 12 12 5 19 12"></polyline></svg>';
    backToTop.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
    });
    document.body.append(backToTop);

    // « Alerte info » et « En direct » : pastille façon Dynamic Island, en haut de toutes les pages (vitrine.js).

    // ── Téléphone : barre d'onglets en bas (comme l'appli d'un média) ──
    // Pas sur la page article : sa propre barre d'actions (écouter, taille, enregistrer, partager) y est déjà.
    const page = location.pathname.split("/").pop() || "index.html";
    if (document.querySelector(".main-header") && page !== "article.html" && !document.querySelector(".tab-bar")) {
        const TAB_ICONS = {
            home: '<path d="M4 11.2 12 4l8 7.2V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
            rubriques: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
            search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
            radio: '<path d="M4 10a8 8 0 0 1 16 0"/><path d="M7.5 10a4.5 4.5 0 0 1 9 0"/><circle cx="12" cy="10" r="1.2" fill="currentColor"/><path d="M12 11.5V20"/><path d="M9 20h6"/>',
            games: '<path d="M7.5 7h9a5 5 0 0 1 5 5v.5a4.5 4.5 0 0 1-8 2.8l-.3-.3h-2.4l-.3.3a4.5 4.5 0 0 1-8-2.8V12a5 5 0 0 1 5-5z"/><path d="M7.5 10v4M5.5 12h4"/><circle cx="15.5" cy="11" r=".6" fill="currentColor"/><circle cx="17.5" cy="13" r=".6" fill="currentColor"/>',
            saved: '<path d="M7 3.5h10a1 1 0 0 1 1 1V21l-6-4-6 4V4.5a1 1 0 0 1 1-1z"/>'
        };
        const tabs = [
            { key: "home", label: "Accueil", href: "index.html", active: page === "index.html" },
            { key: "rubriques", label: "Rubriques", active: page === "rubrique.html" },
            { key: "search", label: "Recherche", href: "recherche.html", active: page === "recherche.html" },
            { key: "radio", label: "Radio", aria: "Écouter la radio" },
            { key: "games", label: "JƎUX", aria: "Jeux", href: "jeux.html", active: page === "jeux.html" },
            { key: "saved", label: "Lectures", aria: "Mes lectures", href: "lectures.html", active: page === "lectures.html" }
        ];
        const TAB_LAND_KEY = "lenvers-tab-land";
        const bounceTab = (item) => {
            if (!item) return;
            item.classList.remove("is-bounce");
            void item.offsetWidth;
            item.classList.add("is-bounce");
            window.clearTimeout(Number(item.dataset.bounceTimer));
            item.dataset.bounceTimer = String(window.setTimeout(() => item.classList.remove("is-bounce"), 760));
        };
        const bar = document.createElement("nav");
        bar.className = "tab-bar";
        bar.setAttribute("aria-label", "Navigation principale (raccourcis)");
        tabs.forEach(({ key, label, aria, href, active }) => {
            const item = document.createElement(href ? "a" : "button");
            item.className = `tab-bar-item is-${key}`;
            if (href) item.href = href;
            else item.type = "button";
            if (active) {
                item.classList.add("is-active");
                if (href) item.setAttribute("aria-current", "page");
            }
            if (aria) item.setAttribute("aria-label", aria);
            const extra = key === "radio" ? '<span class="tab-bar-eq" aria-hidden="true"><i></i><i></i><i></i></span>' : "";
            item.innerHTML = `<span class="tab-bar-icon"><svg viewBox="0 0 24 24" aria-hidden="true">${TAB_ICONS[key]}</svg>${extra}</span><span class="tab-bar-label"${aria ? ' aria-hidden="true"' : ""}>${label}</span>`;
            item.addEventListener("click", (event) => {
                window.lenversHaptic(8);
                // L'icône rebondit au toucher ; la page ouverte la fait « atterrir » à son tour.
                bounceTab(item);
                if (href && !item.classList.contains("is-active")) {
                    try { sessionStorage.setItem(TAB_LAND_KEY, key); } catch { /* stockage indisponible */ }
                }
                // Onglet de la page en cours : retour en haut (comme sur iPhone), sans recharger.
                if (href && item.classList.contains("is-active")) {
                    event.preventDefault();
                    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
                }
            });
            bar.append(item);
        });
        // Pastille de verre qui glisse vers l'onglet touché (comme sur iOS).
        const glider = document.createElement("span");
        glider.className = "tab-bar-glider";
        glider.setAttribute("aria-hidden", "true");
        bar.prepend(glider);
        const visibleItems = () => [...bar.querySelectorAll(".tab-bar-item")].filter((item) => !item.hidden);
        let gliderTarget = bar.querySelector(".tab-bar-item.is-active");
        const moveGlider = () => {
            const items = visibleItems();
            bar.style.setProperty("--tab-count", String(items.length));
            const index = gliderTarget ? items.indexOf(gliderTarget) : -1;
            bar.style.setProperty("--tab-index", String(Math.max(index, 0)));
            bar.classList.toggle("has-active", index >= 0);
        };
        bar.querySelectorAll(".tab-bar-item:not(.is-radio)").forEach((item) => item.addEventListener("click", () => {
            gliderTarget = item;
            moveGlider();
        }));
        // « Rubriques » ouvre le menu (liste de toutes les rubriques).
        bar.querySelector(".is-rubriques").addEventListener("click", () => {
            if (menuButton && menuPanel?.hidden) menuButton.click();
        });

        // « Radio » : remplace la pastille flottante sur téléphone. Fonctionne aussi pendant l'écoute
        // continue (la page est alors dans un cadre et le lecteur dans la fenêtre principale).
        const radioTab = bar.querySelector(".is-radio");
        radioTab.hidden = true;
        const radioApi = () => {
            try {
                if (window.top !== window && window.top.__lenversRadioShell) return window.top.__lenversRadio;
            } catch { /* fenêtre principale inaccessible */ }
            return window.__lenversRadio;
        };
        const paintRadio = (state) => {
            if (!state) return;
            radioTab.hidden = !state.available;
            radioTab.classList.toggle("is-on", state.open);
            radioTab.classList.toggle("is-playing", state.playing);
            radioTab.setAttribute("aria-pressed", String(state.playing));
            radioTab.setAttribute("aria-label", state.playing ? "Mettre la radio en pause" : "Écouter la radio");
            moveGlider();
        };
        radioTab.addEventListener("click", () => radioApi()?.activate());
        window.addEventListener("lenvers:radio-state", (event) => paintRadio(event.detail));
        paintRadio(radioApi()?.state?.());
        moveGlider();

        // Arrivée par un onglet : l'icône de la page ouverte rebondit une fois (après la transition).
        try {
            const landed = sessionStorage.getItem(TAB_LAND_KEY);
            sessionStorage.removeItem(TAB_LAND_KEY);
            const target = landed && bar.querySelector(`.tab-bar-item.is-${CSS.escape(landed)}.is-active`);
            if (target) window.setTimeout(() => bounceTab(target), 260);
        } catch { /* stockage indisponible */ }

        // Bulle manipulable (comme la barre d'onglets d'iOS 26) : on glisse le doigt le long de la barre,
        // la bulle suit et grossit comme une loupe ; au lâcher, elle se cale sur l'onglet et l'ouvre.
        // Un simple toucher reste un toucher (le glissement démarre après 8 px à l'horizontale).
        let drag = null;
        let swallowClick = false;
        const itemUnder = (x, items) => {
            let best = items[0];
            let bestDistance = Infinity;
            items.forEach((item) => {
                const box = item.getBoundingClientRect();
                const distance = Math.abs(x - (box.left + box.width / 2));
                if (distance < bestDistance) { bestDistance = distance; best = item; }
            });
            return best;
        };
        const placeGlider = (x) => {
            const barBox = bar.getBoundingClientRect();
            const width = glider.offsetWidth; // largeur sans l'effet loupe (transform)
            const inner = barBox.width - 12;
            const offset = Math.min(Math.max(x - barBox.left - 6 - width / 2, 0), inner - width);
            bar.style.setProperty("--drag-x", `${offset}px`);
        };
        const endDrag = (event, cancelled) => {
            if (!drag) return;
            const { started, hover, pointerId } = drag;
            drag = null;
            try { bar.releasePointerCapture(pointerId); } catch { /* déjà relâché */ }
            bar.querySelectorAll(".tab-bar-item.is-hover").forEach((item) => item.classList.remove("is-hover"));
            if (!started) return; // simple toucher : le clic habituel s'en charge
            bar.classList.remove("is-dragging");
            swallowClick = true;
            window.setTimeout(() => { swallowClick = false; }, 450);
            if (cancelled || !hover) { moveGlider(); return; }
            window.lenversHaptic?.(12);
            if (hover.classList.contains("is-active")) { moveGlider(); return; }
            // La bulle se cale sur l'onglet choisi, puis l'onglet agit comme s'il avait été touché.
            if (!hover.classList.contains("is-radio")) gliderTarget = hover;
            moveGlider();
            swallowClick = false;
            hover.click();
            swallowClick = true; // le clic que le navigateur envoie ensuite sur l'onglet de départ
            if (hover.classList.contains("is-radio") || hover.classList.contains("is-rubriques")) {
                // Radio et Rubriques n'ouvrent pas de page : la bulle revient sur la page en cours.
                gliderTarget = bar.querySelector(".tab-bar-item.is-active");
                window.setTimeout(moveGlider, 260);
            }
        };
        bar.addEventListener("pointerdown", (event) => {
            if (event.button !== 0 || bar.classList.contains("is-hidden")) return;
            drag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, started: false, hover: null };
        });
        bar.addEventListener("pointermove", (event) => {
            if (!drag || event.pointerId !== drag.pointerId) return;
            const dx = event.clientX - drag.startX;
            if (!drag.started) {
                if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(event.clientY - drag.startY)) return;
                drag.started = true;
                try { bar.setPointerCapture(event.pointerId); } catch { /* capture indisponible */ }
                bar.classList.add("is-dragging");
                window.lenversHaptic?.(6);
            }
            event.preventDefault();
            placeGlider(event.clientX);
            const hover = itemUnder(event.clientX, visibleItems());
            if (hover !== drag.hover) {
                drag.hover?.classList.remove("is-hover");
                hover.classList.add("is-hover");
                if (drag.hover) window.lenversHaptic?.(5);
                drag.hover = hover;
            }
        });
        bar.addEventListener("pointerup", (event) => endDrag(event, false));
        bar.addEventListener("pointercancel", (event) => endDrag(event, true));
        // Après un glissement, le navigateur peut envoyer un clic sur l'onglet de départ : on l'ignore.
        bar.addEventListener("click", (event) => {
            if (!swallowClick) return;
            event.preventDefault();
            event.stopImmediatePropagation();
        }, true);

        // Pastille : nombre d'articles mis de côté.

        const savedTab = bar.querySelector(".is-saved .tab-bar-icon");
        const paintSaved = () => {
            const total = typeof savedArticles !== "undefined" && savedArticles.list ? savedArticles.list().length : 0;
            let badge = savedTab.querySelector(".tab-bar-badge");
            if (!total) { badge?.remove(); return; }
            if (!badge) {
                badge = document.createElement("span");
                badge.className = "tab-bar-badge";
                badge.setAttribute("aria-hidden", "true");
                savedTab.append(badge);
            }
            badge.textContent = total > 9 ? "9+" : String(total);
        };
        paintSaved();
        document.addEventListener("click", (event) => {
            if (event.target.closest(".save-btn")) window.setTimeout(paintSaved, 150);
        });
        window.addEventListener("storage", paintSaved);
        window.addEventListener("lenvers:favorites-changed", () => window.setTimeout(paintSaved, 0));
        document.body.append(bar);
        document.documentElement.classList.add("has-tab-bar");

        // Se range quand on descend (lecture), revient dès qu'on remonte.
        let lastTabY = window.scrollY;
        let tabTicking = false;
        window.addEventListener("scroll", () => {
            if (tabTicking) return;
            tabTicking = true;
            requestAnimationFrame(() => {
                const y = window.scrollY;
                const nearEnd = y + window.innerHeight > document.documentElement.scrollHeight - 160;
                if (Math.abs(y - lastTabY) > 6) {
                    const hide = y > lastTabY && y > 240 && !nearEnd;
                    bar.classList.toggle("is-hidden", hide);
                    document.documentElement.classList.toggle("tab-bar-hidden", hide);
                }
                lastTabY = y;
                tabTicking = false;
            });
        }, { passive: true });
    }

    // ── Écoute continue : la page est dans un cadre, le lecteur radio dans la fenêtre principale.
    // On recopie là-haut l'état des barres du bas pour que le lecteur se place au-dessus d'elles.
    try {
        if (window.top !== window && window.top.__lenversRadioShell) {
            const topRoot = window.top.document.documentElement;
            const MIRRORED = ["has-tab-bar", "tab-bar-hidden", "has-action-bar"];
            const mirror = () => MIRRORED.forEach((name) => topRoot.classList.toggle(name, document.documentElement.classList.contains(name)));
            mirror();
            new MutationObserver(mirror).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
        }
    } catch { /* fenêtre principale inaccessible */ }

    // ── Pages principales chargées d'avance (onglets, menu) : on y arrive sans attente ──
    if (HTMLScriptElement.supports?.("speculationrules") && !document.querySelector("script[data-lenvers-prefetch]")) {
        const here = location.pathname.split("/").pop() || "index.html";
        const urls = ["index.html", "recherche.html", "jeux.html", "lectures.html"]
            .filter((file) => file !== here)
            .map((file) => `/legacy/${file}`);
        const rules = document.createElement("script");
        rules.type = "speculationrules";
        rules.dataset.lenversPrefetch = "1";
        rules.textContent = JSON.stringify({ prefetch: [{ source: "list", urls, eagerness: "eager" }] });
        document.head.append(rules);
    }

    // ── Page rubrique : bouton « Suivre » à côté du titre ──
    const rubriqueTitle = document.getElementById("rubrique-title");
    const rubriqueKey = new URLSearchParams(location.search).get("cat") || "politique";
    if (rubriqueTitle && mediaData[rubriqueKey] && !document.querySelector(".follow-btn")) {
        const followButton = document.createElement("button");
        followButton.type = "button";
        followButton.className = "follow-btn";
        const paint = () => {
            const on = window.lenversFollow.has(rubriqueKey);
            const name = mediaData[rubriqueKey]?.titre || rubriqueTitle.textContent;
            followButton.setAttribute("aria-pressed", String(on));
            followButton.setAttribute("aria-label", on ? `Ne plus suivre la rubrique ${name}` : `Suivre la rubrique ${name}`);
            followButton.innerHTML = on
                ? '<span class="follow-icon" aria-hidden="true">✓</span><span>Suivie</span>'
                : '<span class="follow-icon" aria-hidden="true">+</span><span>Suivre</span>';
        };
        paint();
        // Une fois la rubrique suivie : « M'alerter des nouveaux articles » (notification à chaque nouvel article).
        const alertButton = document.createElement("button");
        alertButton.type = "button";
        alertButton.className = "follow-alert";
        alertButton.hidden = true;
        const rubricName = () => mediaData[rubriqueKey]?.titre || rubriqueTitle.textContent;
        const pushState = () => (window.lenversPush ? window.lenversPush.state().catch(() => "unsupported") : Promise.resolve("unsupported"));
        const paintAlert = async () => {
            const state = await pushState();
            alertButton.hidden = !window.lenversFollow.has(rubriqueKey) || state === "unsupported" || state === "blocked";
            alertButton.dataset.state = state;
            alertButton.disabled = state === "on";
            alertButton.innerHTML = state === "on"
                ? '<span aria-hidden="true">🔔</span><span>Alertes actives</span>'
                : '<span aria-hidden="true">🔔</span><span>M’alerter des nouveaux articles</span>';
        };
        alertButton.addEventListener("click", async () => {
            const state = await pushState();
            if (state === "needs-install") { await window.lenversPush.toggle(); return; }
            if (state !== "off") return;
            alertButton.disabled = true;
            try {
                await window.lenversPush.enable();
                window.lenversToast?.(`C’est noté : une alerte à chaque nouvel article « ${rubricName()} ».`, "success");
                window.dispatchEvent(new CustomEvent("lenvers:push-changed"));
            } catch (error) {
                window.lenversToast?.(error.message, "error");
            }
            paintAlert();
        });
        followButton.addEventListener("click", async () => {
            const on = window.lenversFollow.toggle(rubriqueKey);
            paint();
            const alertsOn = (await pushState()) === "on";
            window.lenversToast?.(on
                ? (alertsOn
                    ? `Rubrique suivie : une alerte à chaque nouvel article, et ses articles dans « Pour vous ».`
                    : `Rubrique suivie : ses derniers articles s’afficheront dans « Pour vous » sur l’accueil.`)
                : "Vous ne suivez plus cette rubrique.");
            paintAlert();
        });
        document.addEventListener("lenvers:follow-changed", () => { paint(); paintAlert(); });
        window.addEventListener("lenvers:push-changed", paintAlert);
        rubriqueTitle.after(followButton);
        followButton.after(alertButton);
        paintAlert();
    }

    // ── Verre liquide : le reflet suit la souris sur les surfaces de verre (ordinateur seulement) ──
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches
        && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const GLASS = ".main-header, .tab-bar, .search-panel .search-field, .search-panel .search-results, "
            + ".btn-abonner, .icon-circle, .theme-toggle, .menu-btn, .radio-pill, .btn-up, .une-status, .read-left, .site-toast";
        let glassFrame = 0;
        let lastGlass = null;
        document.addEventListener("pointermove", (event) => {
            if (glassFrame) return;
            glassFrame = requestAnimationFrame(() => {
                glassFrame = 0;
                const target = event.target instanceof Element ? event.target.closest(GLASS) : null;
                if (lastGlass && lastGlass !== target) lastGlass.classList.remove("lg-lit");
                lastGlass = target;
                if (!target) return;
                const box = target.getBoundingClientRect();
                target.style.setProperty("--lg-x", `${event.clientX - box.left}px`);
                target.style.setProperty("--lg-y", `${event.clientY - box.top}px`);
                target.classList.add("lg-lit");
            });
        }, { passive: true });
        document.addEventListener("pointerleave", () => lastGlass?.classList.remove("lg-lit"));
    }

    // ── Micro-animation : halo lumineux qui suit la souris sur les cartes (ordinateur seulement) ──
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches
        && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const glowCards = ".home-article-card, .rub-card, .related-card, .fil-card, .article-end-next, .market-card";
        let glowFrame = 0;
        document.addEventListener("pointermove", (event) => {
            if (glowFrame) return;
            glowFrame = requestAnimationFrame(() => {
                glowFrame = 0;
                const card = event.target.closest?.(glowCards);
                if (!card) return;
                const box = card.getBoundingClientRect();
                card.style.setProperty("--glow-x", `${event.clientX - box.left}px`);
                card.style.setProperty("--glow-y", `${event.clientY - box.top}px`);
            });
        }, { passive: true });
    }

    // ── Transition : la photo de la carte cliquée « glisse » jusqu'à la grande photo de l'article ──
    document.addEventListener("click", (event) => {
        const link = event.target.closest?.('a[href*="article.html?slug="]');
        if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || link.target === "_blank") return;
        const image = link.querySelector("img");
        if (!image || !image.complete || !image.naturalWidth) return;
        document.querySelectorAll("img").forEach((other) => { if (other !== image) other.style.viewTransitionName = ""; });
        image.style.viewTransitionName = "article-photo";
        try {
            sessionStorage.setItem("lenvers-vt", JSON.stringify({
                slug: new URL(link.href, location.href).searchParams.get("slug"),
                src: image.currentSrc || image.src,
                at: Date.now()
            }));
        } catch { /* stockage indisponible */ }
    });
    // Retour arrière : la vignette ne garde pas son nom de transition.
    window.addEventListener("pageshow", () => {
        document.querySelectorAll("img").forEach((image) => { if (image.style.viewTransitionName) image.style.viewTransitionName = ""; });
    });

    // ── Préchargement au survol (ou au toucher) ──
    // Chrome et Edge préparent déjà la page grâce aux « speculation rules » des pages.
    // Ailleurs (Safari, Firefox), on télécharge la page visée dès que le pointeur s'y pose :
    // au clic, elle est déjà là.
    const supportsSpeculation = typeof HTMLScriptElement !== "undefined"
        && typeof HTMLScriptElement.supports === "function"
        && HTMLScriptElement.supports("speculationrules");
    const prefetched = new Set();
    const saveData = navigator.connection?.saveData === true;
    const prefetchLink = (event) => {
        const link = event.target.closest?.("a[href]");
        if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
        let url;
        try { url = new URL(link.href, location.href); } catch { return; }
        if (url.origin !== location.origin || !url.pathname.startsWith("/legacy/") || /admin/i.test(url.pathname)) return;
        if (url.pathname === location.pathname && url.search === location.search) return;
        const key = url.pathname + url.search;
        if (prefetched.has(key) || prefetched.size > 40) return;
        prefetched.add(key);
        const hint = document.createElement("link");
        hint.rel = "prefetch";
        hint.href = key;
        document.head.append(hint);
    };
    if (!supportsSpeculation && !saveData) {
        let hoverTimer = 0;
        document.addEventListener("pointerover", (event) => {
            window.clearTimeout(hoverTimer);
            hoverTimer = window.setTimeout(() => prefetchLink(event), 80);
        }, { passive: true });
        document.addEventListener("touchstart", prefetchLink, { passive: true });
        document.addEventListener("focusin", prefetchLink);
    }

    // Lien d'évitement pour le clavier et les lecteurs d'écran : premier élément atteint avec Tab.
    const mainContent = document.querySelector("main");
    if (mainContent && !document.querySelector(".skip-link")) {
        if (!mainContent.id) mainContent.id = "main";
        if (!mainContent.hasAttribute("tabindex")) mainContent.setAttribute("tabindex", "-1");
        const skip = document.createElement("a");
        skip.className = "skip-link";
        skip.href = `#${mainContent.id}`;
        skip.textContent = "Aller au contenu";
        skip.addEventListener("click", (event) => {
            event.preventDefault();
            mainContent.focus({ preventScroll: true });
            mainContent.scrollIntoView({ block: "start" });
        });
        document.body.prepend(skip);
    }

    // Hauteur réelle de l'en-tête (elle change au défilement) : sert au ruban des rubriques collant sur mobile.
    const mainHeader = document.querySelector(".main-header");
    if (mainHeader && "ResizeObserver" in window) {
        new ResizeObserver(() => {
            document.documentElement.style.setProperty("--header-h", `${Math.round(mainHeader.getBoundingClientRect().height)}px`);
        }).observe(mainHeader);
    }

    let headerScrollScheduled = false;
    // En-tête « adaptatif » : au-dessus d'un fond foncé (blocs bordeaux, lettre du soir…), la capsule
    // de verre passe en verre bordeaux avec le logo en blanc, au lieu de virer au rose délavé.
    const headerBox = document.querySelector(".main-header");
    const IGNORED_UNDER = ".tab-bar, .radio-dock, .btn-up, .read-left, .reading-progress, .site-scroll-progress, .site-toast, .skip-link";
    const isDarkBackground = (element) => {
        for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
            if (node.tagName === "IMG" || node.tagName === "VIDEO") return false; // photo : le verre clair reste lisible
            const style = getComputedStyle(node);
            // Fond en dégradé (blocs bordeaux) : on prend sa première couleur.
            const gradient = /gradient/.test(style.backgroundImage) ? style.backgroundImage.match(/rgba?\([^)]+\)/) : null;
            const color = (gradient ? gradient[0] : style.backgroundColor).match(/[\d.]+/g);
            if (!color) continue;
            const [r, g, b, a = 1] = color.map(Number);
            if (a < 0.5) continue;
            return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.35;
        }
        return false;
    };
    const updateHeaderTone = () => {
        if (!headerBox) return;
        let dark = false;
        if (document.body.classList.contains("is-scrolled") && document.documentElement.dataset.theme !== "dark") {
            const box = headerBox.getBoundingClientRect();
            const y = box.top + box.height / 2;
            const votes = [0.12, 0.5, 0.88].filter((ratio) => {
                const under = document.elementsFromPoint(box.left + box.width * ratio, y)
                    .find((node) => !headerBox.contains(node) && !node.closest(IGNORED_UNDER));
                return under && isDarkBackground(under);
            }).length;
            dark = votes >= 2;
        }
        document.body.classList.toggle("header-on-dark", dark);
    };

    // Deux seuils bien écartés : l'en-tête perd jusqu'à ~65 px en se compactant, et le navigateur décale
    // alors la page d'autant. Avec un seul seuil, ce décalage le faisait rebasculer (en-tête qui « bug »).
    const updateHeaderState = () => {
        const scrolled = window.scrollY;
        const compact = document.body.classList.contains("is-scrolled");
        if (!compact && scrolled > 140) document.body.classList.add("is-scrolled");
        else if (compact && scrolled < 20) document.body.classList.remove("is-scrolled");
        backToTop.classList.toggle("is-visible", scrolled > 280);
        updateHeaderTone();
        headerScrollScheduled = false;
    };
    window.addEventListener("scroll", () => {
        if (headerScrollScheduled) return;
        headerScrollScheduled = true;
        window.requestAnimationFrame(updateHeaderState);
    }, { passive: true });
    updateHeaderState();
    // Changement de thème : la teinte de l'en-tête est recalculée.
    new MutationObserver(() => requestAnimationFrame(updateHeaderTone))
        .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.querySelector(".reading-progress")) {
        const progress = document.createElement("div");
        progress.className = "site-scroll-progress";
        progress.setAttribute("aria-hidden", "true");
        progress.innerHTML = "<span></span>";
        document.body.prepend(progress);

        const fill = progress.firstElementChild;
        let progressScheduled = false;
        const updateScrollProgress = () => {
            const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
            const amount = scrollableHeight > 0 ? Math.min(1, window.scrollY / scrollableHeight) : 0;
            fill.style.transform = `scaleX(${amount})`;
            progressScheduled = false;
        };
        window.addEventListener("scroll", () => {
            if (progressScheduled) return;
            progressScheduled = true;
            window.requestAnimationFrame(updateScrollProgress);
        }, { passive: true });
        updateScrollProgress();
    }

    const setupMotionEffects = () => {
        if (reducedMotion || !("IntersectionObserver" in window)) return;

        document.documentElement.classList.add("motion-ok");
        const revealObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                entry.target.classList.add("is-visible");
                observer.unobserve(entry.target);
                // Une fois apparu, plus de délai : le survol réagit tout de suite.
                window.setTimeout(() => entry.target.style.setProperty("--reveal-delay", "0ms"), 1300);
            });
        }, { threshold: 0.08, rootMargin: "0px 0px -24px 0px" });
        const revealItems = document.querySelectorAll(
            ".fil-card, .home-article-card, .video-card, .article-item, " +
            ".hero-text, .section-heading, .podcast-banner, " +
            ".footer-top-left, .footer-top-right, .hero-left, " +
            ".quote-block, .reperes-block, .section-title-row"
        );
        const siblingIndexes = new Map();
        revealItems.forEach((element) => {
            element.classList.add("reveal");
            const parent = element.parentElement;
            const siblingIndex = siblingIndexes.get(parent) || 0;
            siblingIndexes.set(parent, siblingIndex + 1);
            element.style.setProperty("--reveal-delay", `${Math.min(siblingIndex, 4) * 70}ms`);
            revealObserver.observe(element);
        });

        // Titres de section : on découpe en lignes visuelles et chacune monte derrière un cache.
        // Le texte d'origine est conservé tel quel pour les lecteurs d'écran.
        document.querySelectorAll(".section-title-header, .explore-left h2, .fil-header-left h2")
            .forEach((heading) => {
                const lines = heading.innerHTML.split(/<br\s*\/?>/i)
                    .map((line) => line.trim())
                    .filter(Boolean);
                if (lines.length === 0) return;

                const label = heading.textContent.trim();
                heading.replaceChildren();
                heading.setAttribute("aria-label", label);

                lines.forEach((line, index) => {
                    const mask = document.createElement("span");
                    mask.className = "line-reveal";
                    mask.setAttribute("aria-hidden", "true");
                    mask.style.setProperty("--line-delay", `${index * 90}ms`);
                    const inner = document.createElement("span");
                    inner.innerHTML = line;
                    mask.append(inner);
                    heading.append(mask);
                    revealObserver.observe(mask);
                });
            });

        // Grandes photos : le cadre se dévoile et l'image reprend sa taille normale.
        // On observe le parent : la photo elle-même est masquée par son clip-path,
        // et Chrome la considère alors comme jamais visible.
        const mediaByParent = new Map();
        const mediaObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                (mediaByParent.get(entry.target) || []).forEach((media) => media.classList.add("is-visible"));
                observer.unobserve(entry.target);
            });
        }, { threshold: 0 });
        document.querySelectorAll(".article-figure, .fil-card-media")
            .forEach((media) => {
                const parent = media.parentElement || media;
                media.classList.add("media-reveal");
                if (!mediaByParent.has(parent)) mediaByParent.set(parent, []);
                mediaByParent.get(parent).push(media);
                mediaObserver.observe(parent);
            });

        if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
            document.querySelectorAll(".home-article-card, .fil-card").forEach((card) => {
                card.addEventListener("pointermove", (event) => {
                    const bounds = card.getBoundingClientRect();
                    const x = ((event.clientX - bounds.left) / bounds.width) * 100;
                    const y = ((event.clientY - bounds.top) / bounds.height) * 100;
                    card.style.setProperty("--spotlight-x", `${x}%`);
                    card.style.setProperty("--spotlight-y", `${y}%`);
                });
                card.addEventListener("pointerleave", () => {
                    card.style.removeProperty("--spotlight-x");
                    card.style.removeProperty("--spotlight-y");
                });
            });

        }

        const heroPhoto = document.querySelector(".hero-img, .hero-right");
        if (heroPhoto) {
            window.requestAnimationFrame(() => heroPhoto.classList.add("hero-reveal"));

            let parallaxTicking = false;
            let heroVisible = true;
            const updateHeroParallax = () => {
                parallaxTicking = false;
                if (!heroVisible) return;
                const bounds = heroPhoto.getBoundingClientRect();
                const distanceFromCenter = bounds.top + bounds.height / 2 - window.innerHeight / 2;
                const offset = Math.max(-20, Math.min(20, distanceFromCenter * -0.05));
                heroPhoto.style.transform = `translateY(${offset}px)`;
            };
            new IntersectionObserver((entries) => { heroVisible = entries.some((entry) => entry.isIntersecting); }).observe(heroPhoto);
            window.addEventListener("scroll", () => {
                if (parallaxTicking || !heroVisible) return;
                parallaxTicking = true;
                window.requestAnimationFrame(updateHeroParallax);
            }, { passive: true });
            // Première position calculée après le premier affichage (pas pendant le chargement).
            window.addEventListener("load", () => window.requestAnimationFrame(updateHeroParallax), { once: true });
        }
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", setupMotionEffects, { once: true });
    } else {
        setupMotionEffects();
    }
})();