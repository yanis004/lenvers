(() => {
    const form = document.getElementById("article-form");
    const list = document.getElementById("article-list");
    const filter = document.getElementById("article-filter");
    const count = document.getElementById("article-count");
    const status = document.getElementById("admin-status");
    const storageNote = document.getElementById("storage-note");
    const categorySelect = document.getElementById("article-category-input");
    const editorHeading = document.getElementById("editor-heading");
    const saveButton = document.getElementById("save-article");
    const cancelButton = document.getElementById("cancel-edit");
    const logoutButton = document.getElementById("admin-logout");
    const fields = {
        title: document.getElementById("article-title-input"),
        deck: document.getElementById("article-deck-input"),
        type: document.getElementById("article-type-input"),
        image: document.getElementById("article-image-input"),
        alt: document.getElementById("article-alt-input"),
        content: document.getElementById("article-content-input")
    };
    let editingSlug = null;

    Object.entries(mediaData).forEach(([key, category]) => {
        const option = document.createElement("option");
        option.value = key;
        option.textContent = category.titre;
        categorySelect.append(option);
    });

    if (articleStorage.error) {
        storageNote.classList.add("is-error");
        storageNote.textContent = `Le stockage local n’est pas accessible : ${articleStorage.error}. Les modifications ne pourront pas être enregistrées.`;
    }

    function setStatus(message) {
        status.textContent = message;
    }

    logoutButton.addEventListener("click", () => {
        window.parent.postMessage("lenvers-admin-signout", window.location.origin);
    });

    function slugify(title) {
        return slugifyArticle(title) || "article";
    }

    function createUniqueSlug(title, articles) {
        const base = slugify(title);
        let candidate = base;
        let suffix = 2;
        while (articles.some((article) => article.slug === candidate)) {
            candidate = `${base}-${suffix}`;
            suffix += 1;
        }
        return candidate;
    }

    function serializeSections(sections) {
        return sections.map((section) =>
            `## ${section.titre}\n${section.paragraphes.join("\n\n")}`
        ).join("\n\n\n");
    }

    function parseSections(value) {
        const blocks = value.trim().split(/\n(?=##\s)/);
        const sections = blocks.map((block, index) => {
            const lines = block.trim().split(/\r?\n/);
            const hasHeading = /^##\s+/.test(lines[0]);
            const titre = hasHeading ? lines.shift().replace(/^##\s+/, "").trim() : `À retenir${index ? ` ${index + 1}` : ""}`;
            const text = lines.join("\n").trim();
            const paragraphes = text.split(/\n\s*\n/).map((paragraph) =>
                paragraph.replace(/\s*\n\s*/g, " ").trim()
            ).filter(Boolean);
            if (!titre || paragraphes.length === 0) return null;
            return { titre, paragraphes };
        }).filter(Boolean);

        if (!sections.length) {
            throw new Error("Ajoute au moins un titre de partie et un paragraphe.");
        }
        return sections;
    }

    function resetEditor() {
        form.reset();
        editingSlug = null;
        editorHeading.textContent = "Nouvel article";
        saveButton.textContent = "Créer l’article";
        cancelButton.hidden = true;
    }

    function fillEditor(article) {
        editingSlug = article.slug;
        fields.title.value = article.titre;
        fields.deck.value = article.desc;
        categorySelect.value = article.categoryKey;
        fields.type.value = article.type;
        fields.image.value = article.image;
        fields.alt.value = article.alt;
        fields.content.value = serializeSections(article.sections);
        editorHeading.textContent = "Modifier l’article";
        saveButton.textContent = "Enregistrer";
        cancelButton.hidden = false;
        setStatus(`Modification de « ${article.titre} ».`);
        fields.title.focus();
    }

    function renderArticles() {
        const query = filter.value.trim().toLocaleLowerCase("fr");
        const articles = homeArticles.filter((article) =>
            `${article.titre} ${article.categorie}`.toLocaleLowerCase("fr").includes(query)
        );
        count.textContent = `${articles.length} / ${homeArticles.length}`;
        list.replaceChildren();

        if (!articles.length) {
            const empty = document.createElement("p");
            empty.className = "admin-empty";
            empty.textContent = homeArticles.length ? "Aucun article ne correspond à la recherche." : "Aucun article pour le moment.";
            list.append(empty);
            return;
        }

        articles.forEach((article) => {
            const item = document.createElement("article");
            item.className = "admin-article";
            const copy = document.createElement("div");
            copy.className = "admin-article-copy";
            const category = document.createElement("span");
            category.className = "admin-article-category";
            category.textContent = article.categoryTitle || article.categorie;
            const title = document.createElement("h3");
            title.textContent = article.titre;
            copy.append(category, title);

            const actions = document.createElement("div");
            actions.className = "admin-article-actions";
            const editButton = document.createElement("button");
            editButton.type = "button";
            editButton.textContent = "Modifier";
            editButton.addEventListener("click", () => fillEditor(article));
            const viewLink = document.createElement("a");
            viewLink.className = "admin-button is-secondary";
            viewLink.href = `article.html?slug=${encodeURIComponent(article.slug)}`;
            viewLink.textContent = "Voir";
            viewLink.setAttribute("aria-label", `Voir l’article : ${article.titre}`);
            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "delete-article";
            deleteButton.textContent = "Supprimer";
            deleteButton.addEventListener("click", () => deleteArticle(article));
            actions.append(editButton, viewLink, deleteButton);
            item.append(copy, actions);
            list.append(item);
        });
    }

    function saveArticles(nextArticles, successMessage) {
        if (!articleStorage.save(nextArticles)) {
            storageNote.classList.add("is-error");
            storageNote.textContent = `Impossible d’enregistrer les changements : ${articleStorage.error}. Vérifie l’espace disponible et les paramètres de stockage de ton navigateur.`;
            setStatus("Les modifications n’ont pas été enregistrées.");
            return false;
        }
        homeArticles.splice(0, homeArticles.length, ...nextArticles);
        storageNote.classList.remove("is-error");
        storageNote.textContent = "Les articles sont enregistrés dans le stockage local de ce navigateur. Ils ne sont pas publiés pour les autres visiteurs.";
        setStatus(successMessage);
        renderArticles();
        return true;
    }

    function deleteArticle(article) {
        if (!window.confirm(`Supprimer « ${article.titre} » ?`)) return;
        const nextArticles = homeArticles.filter((item) => item.slug !== article.slug);
        if (saveArticles(nextArticles, "Article supprimé.")) {
            if (editingSlug === article.slug) resetEditor();
        }
    }

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        const categoryKey = categorySelect.value;
        const category = mediaData[categoryKey];
        if (!category) {
            setStatus("Choisis une rubrique valide.");
            categorySelect.focus();
            return;
        }

        let imageUrl;
        try {
            imageUrl = new URL(fields.image.value.trim());
        } catch {
            setStatus("Saisis une adresse d’image valide en HTTPS.");
            fields.image.focus();
            return;
        }
        if (imageUrl.protocol !== "https:") {
            setStatus("L’image doit être hébergée sur une adresse HTTPS.");
            fields.image.focus();
            return;
        }

        let sections;
        try {
            sections = parseSections(fields.content.value);
        } catch (error) {
            setStatus(error.message);
            fields.content.focus();
            return;
        }

        const existing = editingSlug ? homeArticles.find((article) => article.slug === editingSlug) : null;
        if (editingSlug && !existing) {
            setStatus("Cet article n’existe plus. Actualise la page avant de continuer.");
            return;
        }

        const article = {
            slug: existing ? existing.slug : createUniqueSlug(fields.title.value.trim(), homeArticles),
            categorie: category.titre,
            categoryKey,
            type: fields.type.value.trim(),
            titre: fields.title.value.trim(),
            desc: fields.deck.value.trim(),
            image: imageUrl.href,
            alt: fields.alt.value.trim(),
            date: existing ? existing.date : demoDate(),
            dateISO: existing ? existing.dateISO : demoDate(),
            sections
        };
        const nextArticles = existing
            ? homeArticles.map((item) => item.slug === editingSlug ? article : item)
            : [article, ...homeArticles];
        if (saveArticles(nextArticles, existing ? "Article modifié." : "Article créé.")) {
            resetEditor();
        }
    });

    cancelButton.addEventListener("click", () => {
        resetEditor();
        setStatus("Modification annulée.");
    });
    filter.addEventListener("input", renderArticles);
    renderArticles();
})();