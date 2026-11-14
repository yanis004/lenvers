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

    function render() {
        const slugs = savedArticles.list();
        const articles = slugs.map((slug) => getArticleBySlug(slug)).filter(Boolean);

        // Un article supprimé depuis l'administration ne doit pas rester en mémoire.
        slugs.filter((slug) => !getArticleBySlug(slug)).forEach((slug) => savedArticles.remove(slug));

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
            type.textContent = article.type;
            tags.append(category, type);

            const heading = document.createElement("h3");
            heading.textContent = article.titre;
            const description = document.createElement("p");
            description.className = "home-article-desc";
            description.textContent = article.desc;
            const meta = document.createElement("p");
            meta.className = "home-article-meta";
            meta.textContent = dateFormat.format(new Date(`${article.dateISO || article.date}T12:00:00`));

            copy.append(tags, heading, description, meta);
            link.append(image, copy);
            card.append(link, window.createSaveButton(article.slug));
            return card;
        }));
    }

    clearButton.addEventListener("click", () => {
        if (!window.confirm("Retirer tous les articles de Mes lectures ?")) return;
        savedArticles.list().forEach((slug) => savedArticles.remove(slug));
        render();
    });

    // Le marque-page d'une carte retire l'article : on redessine juste après.
    container.addEventListener("click", (event) => {
        if (!event.target.closest(".save-btn")) return;
        window.setTimeout(render, 220);
    });

    render();
})();