(() => {
    const render = async () => {
    await window.siteDataReady;
    const body = document.getElementById("article-content");
    const params = new URLSearchParams(window.location.search);
    const slug = params.get("slug");
    const article = slug ? getArticleBySlug(slug) : null;

    if (!article) {
        document.title = "Article introuvable — L’envers";
        document.getElementById("article-title").textContent = "Cet article n’est pas disponible.";
        document.getElementById("article-deck").textContent = "Le lien est peut-être incomplet ou l’article a été déplacé.";
        body.replaceChildren();
        // On masque tout ce qui décrirait un article inexistant.
        const crumbLink = document.getElementById("article-category-link");
        if (crumbLink) {
            crumbLink.nextElementSibling?.remove();
            crumbLink.remove();
        }
        document.getElementById("article-breadcrumb-title").textContent = "Article introuvable";
        document.querySelectorAll(".article-figure, .article-aside, .article-byline, .article-tags, .reading-progress")
            .forEach((element) => { element.hidden = true; });
        document.querySelectorAll(".article-byline .save-btn").forEach((button) => button.remove());
        const related = document.getElementById("related-articles");
        if (related) {
            related.replaceChildren();
            homeArticles.slice(0, 3).forEach((item) => related.append(createRelatedCard(item)));
            if (typeof window.decorateSavedArticleCards === "function") window.decorateSavedArticleCards();
        }
        return;
    }

    const category = mediaData[article.categoryKey];
    const figureCaption = document.getElementById("article-image-caption");
    if (figureCaption) {
        // Légende = vraie description de la photo. Un texte générique ou la reprise du titre
        // (anciens brouillons IA : « Photo illustrant : <titre> ») n'est pas affiché : seul le crédit reste.
        const normalize = (value) => String(value || "").toLowerCase().replace(/[\s ]+/g, " ").trim();
        const alt = String(article.alt || "").trim();
        const genericCaption = !alt
            || /^(photo illustrant|photo d[’']illustration|illustration de la rubrique)/i.test(alt)
            || normalize(alt) === normalize(article.titre);
        figureCaption.replaceChildren(genericCaption ? "" : alt);
        if (article.imageCredit) {
            const credit = document.createElement("span");
            credit.className = "figure-credit";
            credit.textContent = `Photo : ${article.imageCredit}`;
            figureCaption.append(credit);
        }
    }
    const takeaway = document.getElementById("article-takeaway");
    if (takeaway) {
        takeaway.textContent = article.desc || "";
        takeaway.hidden = !article.desc;
    }
    const categoryLink = document.getElementById("article-category-link");
    categoryLink.href = `rubrique.html?cat=${encodeURIComponent(article.categoryKey)}`;
    categoryLink.textContent = article.categoryTitle || category?.titre || article.categorie;
    document.getElementById("article-breadcrumb-title").textContent = article.titre;
    document.getElementById("article-category").textContent = article.categorie;
    document.getElementById("article-type").textContent = formatArticleType(article.type);
    document.getElementById("article-title").textContent = article.titre;
    document.getElementById("article-deck").textContent = article.desc;
    document.title = `${article.titre} — L’envers`;

    const image = document.getElementById("article-image");
    const fallbackImage = category && category.image && category.image !== article.image ? category.image : "";
    image.addEventListener("error", () => {
        // Image introuvable : on tente celle de la rubrique, sinon on masque le cadre.
        if (fallbackImage && image.src !== fallbackImage) {
            image.src = fallbackImage;
        } else {
            image.closest("figure")?.setAttribute("hidden", "");
        }
    });
    image.src = article.image || (category && category.image) || "";
    image.alt = article.alt || `Illustration de la rubrique ${article.categorie}`;

    const date = document.getElementById("article-date");
    const rawDate = article.dateISO || article.date;
    const parsedDate = rawDate ? new Date(rawDate) : null;
    if (parsedDate && !Number.isNaN(parsedDate.getTime())) {
        date.dateTime = rawDate;
        date.textContent = new Intl.DateTimeFormat("fr-FR", {
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "Europe/Paris"
        }).format(parsedDate);
    } else {
        date.textContent = "";
    }

    body.replaceChildren();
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

    // Article préparé à partir d'une actualité : on crédite la source.
    let sourceHref = null;
    try {
        const parsed = article.sourceUrl ? new URL(article.sourceUrl) : null;
        if (parsed && (parsed.protocol === "https:" || parsed.protocol === "http:")) sourceHref = parsed.href;
    } catch { /* lien invalide : pas de crédit cliquable */ }
    if (sourceHref) {
        const credit = document.createElement("p");
        credit.className = "article-source";
        credit.append(article.generatedBy
            ? "Article rédigé avec l’aide d’une IA puis relu par la rédaction, à partir d’une information de "
            : "Source : ");
        const link = document.createElement("a");
        link.href = sourceHref;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = article.sourceName || new URL(sourceHref).hostname;
        credit.append(link, ".");
        body.append(credit);
    }

    const wordCount = body.textContent.trim().split(/\s+/).filter(Boolean).length;
    const readingMinutes = Math.max(1, Math.ceil(wordCount / 220));
    document.getElementById("article-reading-time").textContent = `${readingMinutes} min de lecture`;

    const progress = document.querySelector(".reading-progress");
    const progressFill = progress.querySelector("span");
    let ticking = false;
    const updateProgress = () => {
        // 0 % quand le texte entre dans l'écran, 100 % quand sa fin atteint le bas de l'écran.
        const articleTop = body.getBoundingClientRect().top + window.scrollY;
        const start = articleTop - window.innerHeight;
        const end = articleTop + body.offsetHeight - window.innerHeight;
        const percentage = Math.min(100, Math.max(0, ((window.scrollY - start) / Math.max(1, end - start)) * 100));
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
    related.replaceChildren();
    homeArticles.filter((item) => item.slug !== article.slug).slice(0, 3)
        .forEach((item) => related.append(createRelatedCard(item)));
    if (typeof window.decorateSavedArticleCards === "function") window.decorateSavedArticleCards();
    };

    function createRelatedCard(item) {
        const link = document.createElement("a");
        link.className = "related-card";
        link.href = `article.html?slug=${encodeURIComponent(item.slug)}`;
        const img = document.createElement("img");
        img.src = item.image;
        img.alt = item.alt || "";
        img.loading = "lazy";
        const label = document.createElement("span");
        label.textContent = item.categorie;
        const title = document.createElement("h3");
        title.textContent = item.titre;
        link.append(img, label, title);
        return link;
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", render, { once: true });
    } else {
        render();
    }
})();