(() => {
    // Colonne « Aussi à la une » à côté du grand sujet.
    function renderSecondary(hero, articles) {
        hero.querySelector(".une-side")?.remove();
        if (!articles.length) return;
        const side = document.createElement("aside");
        side.className = "une-side";
        side.setAttribute("aria-labelledby", "une-side-title");
        const heading = document.createElement("h2");
        heading.className = "une-side-title";
        heading.id = "une-side-title";
        heading.textContent = "Aussi à la une";
        const list = document.createElement("ol");
        list.className = "une-side-list";
        articles.forEach((article) => {
            const item = document.createElement("li");
            const link = document.createElement("a");
            link.className = "une-item";
            link.href = `article.html?slug=${encodeURIComponent(article.slug)}`;
            const image = document.createElement("img");
            image.src = articleImageUrl(article, 400);
            image.alt = "";
            image.loading = "lazy";
            image.decoding = "async";
            const fallback = mediaData[article.categoryKey]?.image;
            image.addEventListener("error", () => {
                if (article.image && image.src !== article.image && !image.dataset.retried) {
                    image.dataset.retried = "1";
                    image.src = article.image;
                } else if (fallback && image.src !== fallback) image.src = fallback;
            });
            const copy = document.createElement("span");
            copy.className = "une-item-copy";
            const category = document.createElement("span");
            category.className = "une-item-category";
            category.textContent = article.categoryTitle || article.categorie || "";
            const title = document.createElement("span");
            title.className = "une-item-title";
            title.textContent = article.titre;
            const when = relativeTime(article.dateISO || article.date);
            copy.append(category, title);
            if (when) {
                const time = document.createElement("time");
                time.className = "une-item-time";
                time.dateTime = article.dateISO || article.date;
                time.textContent = when;
                copy.append(time);
            }
            link.append(copy, image);
            item.append(link);
            list.append(item);
        });
        side.append(heading, list);
        hero.append(side);
        if (typeof window.decorateSavedArticleCards === "function") window.decorateSavedArticleCards();
    }

    // Pastille d'état au-dessus de la une : le site est vivant (articles publiés aujourd'hui).
    function renderStatus(hero) {
        document.querySelector(".une-status")?.remove();
        const dayFormat = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" });
        const dayKey = (value) => dayFormat.format(new Date(value));
        const today = dayKey(Date.now());
        const stamps = homeArticles.map((article) => Date.parse(article.dateISO || article.date)).filter(Number.isFinite);
        if (!stamps.length) return;
        const todayCount = stamps.filter((stamp) => dayKey(stamp) === today).length;
        const latest = Math.max(...stamps);
        const status = document.createElement("p");
        status.className = "une-status";
        const dot = document.createElement("span");
        dot.className = "une-status-dot";
        dot.setAttribute("aria-hidden", "true");
        const text = document.createElement("span");
        text.textContent = todayCount
            ? `${todayCount} article${todayCount > 1 ? "s" : ""} publié${todayCount > 1 ? "s" : ""} aujourd’hui · dernier ${relativeTime(new Date(latest).toISOString())}`
            : Date.now() - latest < 86400000
                ? `Dernier article publié ${relativeTime(new Date(latest).toISOString())}`
                : `L’essentiel du ${new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" }).format(new Date())}`;
        // Le nombre d'articles du jour défile comme un compteur (voir experience.js).
        if (todayCount) {
            const count = document.createElement("span");
            count.className = "count-up";
            count.dataset.to = String(todayCount);
            count.textContent = String(todayCount);
            text.textContent = text.textContent.replace(/^\d+/, "");
            text.prepend(count);
        }
        status.append(dot, text);
        hero.before(status);
    }

    const render = async () => {
    await window.siteDataReady;
    const container = document.getElementById("home-articles");
    if (!container) return;

    // Les articles cochés « À la une » depuis l'admin remontent en tête, par date
    // la plus récente. Les autres suivent, dans l'ordre reçu du serveur.
    const headlineRank = (article) => (article?.headline === true ? 1 : 0);
    homeArticles.sort((a, b) => {
        const diff = headlineRank(b) - headlineRank(a);
        if (diff) return diff;
        return (Date.parse(b.dateISO || b.date) || 0) - (Date.parse(a.dateISO || a.date) || 0);
    });

    const hero = document.querySelector(".hero-section");
    const lead = homeArticles[0];
    // « Aussi à la une » : les trois sujets suivants, affichés à côté du grand sujet.
    const secondary = homeArticles.slice(1, 4);
    const alreadyShown = new Set([lead, ...secondary].filter(Boolean));
    container.replaceChildren();
    if (hero && lead) {
        const title = hero.querySelector("#lead-title");
        const description = hero.querySelector(".hero-text > p");
        const link = hero.querySelector(".link-arrow");
        const image = hero.querySelector(".hero-img img");
        title.textContent = lead.titre;
        description.textContent = lead.desc;
        link.href = `article.html?slug=${encodeURIComponent(lead.slug)}`;
        image.src = articleImageUrl(lead, 1200);
        image.alt = lead.alt || `Illustration : ${lead.titre}`;
        // Ligne d'informations sous le chapô : rubrique · fraîcheur · temps de lecture.
        let leadMeta = hero.querySelector(".hero-meta");
        if (!leadMeta) {
            leadMeta = document.createElement("p");
            leadMeta.className = "hero-meta";
            link.before(leadMeta);
        }
        const leadMinutes = readingMinutesOf(lead);
        leadMeta.replaceChildren(...[
            lead.categoryTitle || lead.categorie,
            relativeTime(lead.dateISO || lead.date),
            `${leadMinutes} min de lecture`
        ].filter(Boolean).flatMap((part, index) => {
            const span = document.createElement("span");
            span.textContent = part;
            return index ? [Object.assign(document.createElement("span"), { className: "hero-meta-dot", textContent: "·" }), span] : [span];
        }));
        renderSecondary(hero, secondary);
        renderStatus(hero);
    } else if (hero) {
        hero.hidden = true;
    }

    // « En direct » : les derniers articles publiés (hors article à la une),
    // pour qu'une publication depuis l'admin apparaisse immédiatement.
    const byDate = (a, b) => (Date.parse(b.dateISO || b.date) || 0) - (Date.parse(a.dateISO || a.date) || 0);
    const latest = homeArticles.filter((article) => !alreadyShown.has(article)).sort(byDate);
    document.querySelectorAll(".fil-card").forEach((card, index) => {
        const fallbackKey = card.dataset.categoryKey;
        const article = latest[index] || homeArticles.find((item) => item.categoryKey === fallbackKey);
        if (!article) {
            card.hidden = true;
            return;
        }
        const category = mediaData[article.categoryKey];
        card.dataset.categoryKey = article.categoryKey || fallbackKey;

        card.href = `article.html?slug=${encodeURIComponent(article.slug || slugifyArticle(article.titre))}`;
        const image = card.querySelector(".fil-card-media img");
        const categoryLabel = card.querySelector(".card-category");
        const title = card.querySelector(".fil-card-title");
        const summary = card.querySelector(".fil-card-summary");
        if (image) {
            image.src = (article.image ? articleImageUrl(article, 800) : category?.image) || image.src;
            image.alt = article.alt || `Illustration : ${article.titre}`;
        }
        if (categoryLabel) categoryLabel.textContent = article.categorie || category?.titre || "";
        if (title) title.textContent = article.titre;
        if (summary) summary.textContent = article.desc || "";
        const copy = card.querySelector(".fil-card-copy");
        const stamp = article.dateISO || article.date;
        const when = relativeTime(stamp);
        copy?.querySelector(".card-time")?.remove();
        if (copy && when) {
            const time = document.createElement("time");
            time.className = "card-time";
            time.dateTime = stamp;
            time.textContent = when;
            if (isNewSinceLastVisit(stamp)) time.prepend(createNewBadge());
            copy.prepend(time);
        }
    });

    // « Pour vous » : les derniers articles des rubriques suivies, hors sujets déjà affichés plus haut.
    const shownSlugs = new Set([...alreadyShown].map((article) => article.slug));
    document.querySelectorAll(".fil-card:not([hidden])").forEach((card) => {
        const slug = new URL(card.href, location.href).searchParams.get("slug");
        if (slug) shownSlugs.add(slug);
    });
    const renderForYou = () => {
        const section = document.getElementById("for-you");
        if (!section) return;
        const intro = section.querySelector("#for-you-intro");
        const chips = section.querySelector("#for-you-chips");
        const grid = section.querySelector("#for-you-grid");
        let followed = [];
        try { followed = window.lenversFollow?.list() || JSON.parse(localStorage.getItem("lenvers.follow") || "[]"); } catch { followed = []; }
        let dismissed = false;
        try { dismissed = localStorage.getItem("lenvers.follow.later") === "1"; } catch { /* stockage indisponible */ }
        if (!followed.length && dismissed) {
            section.hidden = true;
            return;
        }
        section.hidden = false;
        section.classList.toggle("is-invite", !followed.length);

        // Pastilles : une par rubrique, appuyée = suivie.
        chips.replaceChildren(...Object.entries(mediaData).map(([key, category]) => {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "for-you-chip";
            chip.dataset.key = key;
            const on = followed.includes(key);
            chip.setAttribute("aria-pressed", String(on));
            chip.innerHTML = `<span class="follow-icon" aria-hidden="true">${on ? "✓" : "+"}</span>`;
            chip.append(category.titre);
            chip.addEventListener("click", () => {
                if (window.lenversFollow) window.lenversFollow.toggle(key);
            });
            return chip;
        }));

        if (!followed.length) {
            // Invitation compacte : une ligne, puis les pastilles (le grand titre est masqué).
            intro.replaceChildren(Object.assign(document.createElement("strong"), { textContent: "Pour vous" }),
                " Suivez vos rubriques : leurs derniers articles s’afficheront ici.");
            const later = document.createElement("button");
            later.type = "button";
            later.className = "for-you-later";
            later.textContent = "Plus tard";
            later.addEventListener("click", () => {
                try { localStorage.setItem("lenvers.follow.later", "1"); } catch { /* stockage indisponible */ }
                section.hidden = true;
            });
            chips.append(later);
            grid.replaceChildren();
            return;
        }

        const picks = homeArticles
            .filter((article) => followed.includes(article.categoryKey) && !shownSlugs.has(article.slug))
            .sort(byDate)
            .slice(0, 4);
        const names = followed.map((key) => mediaData[key]?.titre).filter(Boolean);
        intro.textContent = picks.length
            ? `Le meilleur de ${names.length > 1 ? `${names.slice(0, -1).join(", ")} et ${names.at(-1)}` : names[0]}.`
            : "Pas de nouvel article dans vos rubriques pour l’instant : ceux de la une sont déjà affichés plus haut.";
        grid.replaceChildren(...picks.map(createMiniCard));
    };
    renderForYou();
    window.lenversRenderForYou = renderForYou;
    if (!window.lenversForYouBound) {
        window.lenversForYouBound = true;
        document.addEventListener("lenvers:follow-changed", () => {
            // Au clavier, le focus reste sur la pastille qu'on vient d'activer.
            const focusedKey = document.activeElement?.closest?.(".for-you-chip")?.dataset.key;
            window.lenversRenderForYou();
            if (focusedKey) document.querySelector(`.for-you-chip[data-key="${CSS.escape(focusedKey)}"]`)?.focus();
        });
    }

    const dateFormat = new Intl.DateTimeFormat("fr-FR", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Europe/Paris"
    });

    const createCard = (article) => {
        const readTime = readingMinutesOf(article);
        const card = document.createElement("article");
        card.className = "home-article-card";

        const link = document.createElement("a");
        link.className = "home-article-link";
        link.href = `article.html?slug=${encodeURIComponent(article.slug)}`;
        const image = document.createElement("img");
        image.src = articleImageUrl(article, 800);
        image.alt = article.alt;
        image.loading = "lazy";
        image.decoding = "async";

        const content = document.createElement("div");
        content.className = "home-article-copy";
        const metadata = document.createElement("p");
        metadata.className = "article-tags";
        const category = document.createElement("span");
        category.className = "tag-category";
        category.textContent = article.categorie;
        const type = document.createElement("span");
        type.className = "tag-type";
        type.textContent = formatArticleType(article.type);
        metadata.append(category, type);

        const heading = document.createElement("h3");
        heading.textContent = article.titre;
        const description = document.createElement("p");
        description.className = "home-article-desc";
        description.textContent = article.desc;
        const details = document.createElement("p");
        details.className = "home-article-meta";
        const stamp = article.dateISO || article.date;
        const when = relativeTime(stamp);
        if (when) {
            const time = document.createElement("time");
            time.dateTime = stamp;
            time.title = dateFormat.format(new Date(stamp));
            time.textContent = when;
            details.append(time, ` · ${readTime} min de lecture`);
        } else {
            details.textContent = `${readTime} min de lecture`;
        }
        if (isNewSinceLastVisit(stamp)) metadata.prepend(createNewBadge());

        content.append(metadata, heading, description, details);
        link.append(image, content);
        card.append(link);
        return card;
    };

    // 5 articles d’abord (une grande carte + 4 : deux rangées pleines), puis 6 de plus à chaque clic sur « Voir plus d'articles ».
    const FIRST_BATCH = 5;
    const NEXT_BATCH = 6;
    let shown = 0;
    let moreWrap = document.querySelector(".home-more");
    if (!moreWrap) {
        moreWrap = document.createElement("div");
        moreWrap.className = "home-more";
        const moreButton = document.createElement("button");
        moreButton.type = "button";
        moreButton.innerHTML = 'Voir plus d’articles <span aria-hidden="true">↓</span>';
        moreWrap.append(moreButton);
        container.after(moreWrap);
    }
    const moreButton = moreWrap.querySelector("button");
    const showMore = (count) => {
        // L'article à la une n'est pas répété dans la grille.
        const pool = homeArticles.filter((article) => !alreadyShown.has(article));
        const batch = pool.slice(shown, shown + count);
        batch.forEach((article) => container.append(createCard(article)));
        shown += batch.length;
        moreWrap.hidden = shown >= pool.length;
        // Les cartes sont créées après le passage initial de lectures.js :
        // on leur ajoute ici le bouton « Lire plus tard ».
        if (typeof window.decorateSavedArticleCards === "function") window.decorateSavedArticleCards();
        return batch.length;
    };
    moreButton.onclick = () => {
        const firstNew = shown;
        if (showMore(NEXT_BATCH)) container.children[firstNew]?.querySelector("a")?.focus({ preventScroll: true });
    };
    showMore(FIRST_BATCH);

    // Les cartes ajoutées ont décalé la page : on revient sur l'ancre demandée
    // (ex. index.html#newsletter depuis le bouton « S’abonner »).
    if (window.location.hash.length > 1) {
        const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
        if (target) target.scrollIntoView();
    }
    };

    // Script en fin de page : la une est dessinée dès que possible (squelettes animés en attendant).
    render();
})();