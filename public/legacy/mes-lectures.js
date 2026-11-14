(() => {
    const container = document.getElementById("saved-articles");
    if (!container) return;

    const countLabel = document.getElementById("saved-count");
    const clearButton = document.getElementById("clear-saved");

    const dateFormat = new Intl.DateTimeFormat("fr-FR", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Europe/Paris"
    });

    // On ne nettoie les lectures introuvables que si le contenu vient bien de
    // Supabase : avec le contenu de secours, les articles réels seraient effacés à tort.
    let canPrune = false;

    function formatDate(article) {
        const raw = article.dateISO || article.date;
        if (!raw) return "";
        const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00` : raw);
        return Number.isNaN(date.getTime()) ? "" : dateFormat.format(date);
    }

    function render() {
        const slugs = savedArticles.list();
        const articles = slugs.map((slug) => getArticleBySlug(slug)).filter(Boolean);

        // Un article supprimé depuis l'administration ne doit pas rester en mémoire.
        if (canPrune) {
            slugs.filter((slug) => !getArticleBySlug(slug)).forEach((slug) => {
                savedArticles.remove(slug).catch((error) => console.error("Impossible de retirer un article introuvable.", error));
            });
        }

        clearButton.hidden = articles.length === 0;
        countLabel.textContent = articles.length === 0
            ? ""
            : `${articles.length} article${articles.length > 1 ? "s" : ""} mis de côté`;

        if (articles.length === 0) {
            const empty = document.createElement("div");
            empty.className = "saved-empty";
            const title = document.createElement("p");
            title.className = "saved-empty-title";
            title.textContent = "Aucune lecture sauvegardée pour l’instant.";
            const help = document.createElement("p");
            help.textContent = "Touchez le marque-page sur un article pour le retrouver ici.";
            const link = document.createElement("a");
            link.className = "link-arrow";
            link.href = "index.html";
            link.innerHTML = 'Parcourir la une <span class="arrow" aria-hidden="true">→</span>';
            empty.append(title, help, link);
            container.replaceChildren(empty);
            return;
        }

        container.replaceChildren(...articles.map((article) => {
            const card = document.createElement("article");
            card.className = "home-article-card";

            const link = document.createElement("a");
            link.className = "home-article-link";
            link.href = `article.html?slug=${encodeURIComponent(article.slug)}`;

            const image = document.createElement("img");
            image.src = article.image;
            image.alt = article.alt || "";
            image.loading = "lazy";
            image.decoding = "async";

            const copy = document.createElement("div");
            copy.className = "home-article-copy";
            const tags = document.createElement("p");
            tags.className = "article-tags";
            const category = document.createElement("span");
            category.className = "tag-category";
            category.textContent = article.categorie;
            const type = document.createElement("span");
            type.className = "tag-type";
            type.textContent = formatArticleType(article.type);
            tags.append(category, type);

            const heading = document.createElement("h3");
            heading.textContent = article.titre;
            const description = document.createElement("p");
            description.className = "home-article-desc";
            description.textContent = article.desc;
            const meta = document.createElement("p");
            meta.className = "home-article-meta";
            meta.textContent = formatDate(article);

            copy.append(tags, heading, description, meta);
            link.append(image, copy);
            card.append(link, window.createSaveButton(article.slug));
            return card;
        }));
    }

    clearButton.addEventListener("click", async () => {
        if (!window.confirm("Retirer tous les articles de Mes lectures ?")) return;
        clearButton.disabled = true;
        try {
            await Promise.all(savedArticles.list().map((slug) => savedArticles.remove(slug)));
            render();
        } catch (error) {
            console.error("Impossible de vider Mes lectures.", error);
            countLabel.textContent = error.message || "Impossible de vider Mes lectures.";
        } finally {
            clearButton.disabled = false;
        }
    });

    // Le marque-page d'une carte retire l'article : on redessine une fois la
    // modification réellement enregistrée (même si le réseau est lent).
    let ready = false;
    window.addEventListener("lenvers:favorites-changed", () => {
        if (ready) render();
    });

    Promise.all([window.siteDataReady, window.savedArticlesReady]).then(([data]) => {
        canPrune = data?.source === "supabase";
        ready = true;
        render();
    }).catch((error) => {
        console.error("Impossible de charger Mes lectures.", error);
        countLabel.textContent = "Impossible de charger tes lectures.";
    });
})();