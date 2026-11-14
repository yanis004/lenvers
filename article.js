(() => {
    const body = document.getElementById("article-content");
    const params = new URLSearchParams(window.location.search);
    const slug = params.get("slug");
    const article = slug ? getArticleBySlug(slug) : null;

    if (!article) {
        document.title = "Article introuvable — L’envers";
        document.getElementById("article-title").textContent = "Cet article n’est pas disponible.";
        document.getElementById("article-deck").textContent = "Le lien est peut-être incomplet ou l’article a été déplacé.";
        body.replaceChildren();
        return;
    }

    const category = mediaData[article.categoryKey];
    const categoryLink = document.getElementById("article-category-link");
    categoryLink.href = `rubrique.html?cat=${encodeURIComponent(article.categoryKey)}`;
    categoryLink.textContent = article.categoryTitle || article.categorie;
    document.getElementById("article-breadcrumb-title").textContent = article.titre;
    document.getElementById("article-category").textContent = article.categorie;
    document.getElementById("article-type").textContent = formatArticleType(article.type);
    document.getElementById("article-title").textContent = article.titre;
    document.getElementById("article-deck").textContent = article.desc;
    document.title = `${article.titre} — L’envers`;

    const image = document.getElementById("article-image");
    image.src = article.image || (category && category.image) || "";
    image.alt = article.alt || `Illustration de la rubrique ${article.categorie}`;

    const date = document.getElementById("article-date");
    date.dateTime = article.dateISO || article.date;
    date.textContent = new Intl.DateTimeFormat("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Europe/Paris"
    }).format(new Date(`${article.dateISO || article.date}T12:00:00`));

    article.sections.forEach((section) => {
        const sectionElement = document.createElement("section");
        const heading = document.createElement("h2");
        heading.textContent = section.titre;
        sectionElement.append(heading);
        section.paragraphes.forEach((text) => {
            const paragraph = document.createElement("p");
            paragraph.textContent = text;
            sectionElement.append(paragraph);
        });
        body.append(sectionElement);
    });

    const wordCount = body.textContent.trim().split(/\s+/).filter(Boolean).length;
    const readingMinutes = Math.max(1, Math.ceil(wordCount / 220));
    document.getElementById("article-reading-time").textContent = `${readingMinutes} min de lecture`;

    const progress = document.querySelector(".reading-progress");
    const progressFill = progress.querySelector("span");
    let ticking = false;
    const updateProgress = () => {
        const articleTop = body.getBoundingClientRect().top + window.scrollY;
        const articleScrollableHeight = Math.max(1, body.offsetHeight - window.innerHeight);
        const percentage = Math.min(100, Math.max(0, ((window.scrollY - articleTop) / articleScrollableHeight) * 100));
        progressFill.style.transform = `scaleX(${percentage / 100})`;
        progress.setAttribute("aria-valuenow", String(Math.round(percentage)));
        ticking = false;
    };
    const scheduleProgressUpdate = () => {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(updateProgress);
    };
    window.addEventListener("scroll", scheduleProgressUpdate, { passive: true });
    window.addEventListener("resize", scheduleProgressUpdate);
    updateProgress();

    const related = document.getElementById("related-articles");
    homeArticles.filter((item) => item.slug !== article.slug).slice(0, 3).forEach((item) => {
        const link = document.createElement("a");
        link.className = "related-card";
        link.href = `article.html?slug=${encodeURIComponent(item.slug)}`;
        const img = document.createElement("img");
        img.src = item.image;
        img.alt = item.alt;
        img.loading = "lazy";
        const label = document.createElement("span");
        label.textContent = item.categorie;
        const title = document.createElement("h3");
        title.textContent = item.titre;
        link.append(img, label, title);
        related.append(link);
    });
})();