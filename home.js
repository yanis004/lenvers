(() => {
    const container = document.getElementById("home-articles");
    if (!container) return;

    const hero = document.querySelector(".hero-section");
    const lead = homeArticles[0];
    if (hero && lead) {
        const title = hero.querySelector("#lead-title");
        const description = hero.querySelector(".hero-text > p");
        const link = hero.querySelector(".link-arrow");
        const image = hero.querySelector(".hero-img img");
        title.textContent = lead.titre;
        description.textContent = lead.desc;
        link.href = `article.html?slug=${encodeURIComponent(lead.slug)}`;
        image.src = lead.image;
        image.alt = lead.alt || `Illustration : ${lead.titre}`;
    } else if (hero) {
        hero.hidden = true;
    }

    const dateFormat = new Intl.DateTimeFormat("fr-FR", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Europe/Paris"
    });

    homeArticles.forEach((article) => {
        const words = article.sections.flatMap((section) => section.paragraphes)
            .join(" ").trim().split(/\s+/).filter(Boolean).length;
        const readTime = Math.max(1, Math.ceil(words / 220));
        const card = document.createElement("article");
        card.className = "home-article-card";

        const link = document.createElement("a");
        link.className = "home-article-link";
        link.href = `article.html?slug=${encodeURIComponent(article.slug)}`;
        const image = document.createElement("img");
        image.src = article.image;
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
        details.textContent = `${dateFormat.format(new Date(`${article.date}T12:00:00`))} · ${readTime} min de lecture`;

        content.append(metadata, heading, description, details);
        link.append(image, content);
        card.append(link);
        container.append(card);
    });
})();