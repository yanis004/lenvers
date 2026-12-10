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
    const uploadButton = document.getElementById("upload-image");
    const imageFile = document.getElementById("article-image-file");
    const fields = {
        title: document.getElementById("article-title-input"),
        deck: document.getElementById("article-deck-input"),
        type: document.getElementById("article-type-input"),
        image: document.getElementById("article-image-input"),
        alt: document.getElementById("article-alt-input"),
        credit: document.getElementById("article-credit-input"),
        content: document.getElementById("article-content-input"),
        author: document.getElementById("article-author-input"),
        schedule: document.getElementById("article-schedule-input"),
        headline: document.getElementById("article-headline-input")
    };
    const scheduleCard = document.getElementById("schedule-card");
    const scheduleLabel = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
    // Valeur pour un champ « date et heure » (heure locale de l'ordinateur, sans fuseau).
    const toLocalInput = (iso) => {
        const date = new Date(iso);
        if (Number.isNaN(date.getTime())) return "";
        const pad = (value) => String(value).padStart(2, "0");
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
    };
    const setScheduleMinimum = () => {
        if (fields.schedule) fields.schedule.min = toLocalInput(new Date(Date.now() + 5 * 60000).toISOString());
    };
    const newArticleButton = document.getElementById("new-article");
    const navDrafts = document.getElementById("nav-drafts");
    const imagePreview = document.getElementById("image-preview-img");
    const imagePreviewEmpty = document.getElementById("image-preview-empty");
    const imageFileName = document.getElementById("image-file-name");
    let editingSlug = null;
    // Version de l'article telle qu'ouverte dans l'éditeur (date + contenu) : sert à ne jamais écraser
    // le travail d'une autre personne qui aurait enregistré entre-temps.
    let editingBase = null;
    let listFilter = "all";
    let editorDirty = false;

    // Bulle de confirmation en bas de l'écran ; elle s'efface seule après quelques secondes.
    let statusTimer = null;
    function setStatus(message, tone = "info") {
        window.clearTimeout(statusTimer);
        status.textContent = message;
        status.classList.toggle("is-error", tone === "error");
        status.classList.toggle("is-visible", Boolean(message));
        if (message) statusTimer = window.setTimeout(() => status.classList.remove("is-visible"), tone === "error" ? 9000 : 5000);
    }
    status.addEventListener("click", () => status.classList.remove("is-visible"));

    // ── Navigation entre les sections (adresse #articles, #generation…) ──
    const views = [...document.querySelectorAll("[data-view]")];
    const viewLinks = [...document.querySelectorAll("[data-view-link]")];
    function showView(name, { focus = false } = {}) {
        const target = views.some((view) => view.dataset.view === name) ? name : "articles";
        views.forEach((view) => { view.hidden = view.dataset.view !== target; });
        const section = target === "editor" ? "articles" : target;
        viewLinks.forEach((link) => {
            if (link.dataset.viewLink === section) link.setAttribute("aria-current", "page");
            else link.removeAttribute("aria-current");
        });
        if (target !== "editor" && location.hash !== `#${target}`) history.replaceState(null, "", `#${target}`);
        window.scrollTo({ top: 0 });
        if (focus) views.find((view) => view.dataset.view === target)?.querySelector("h1")?.focus({ preventScroll: true });
    }
    viewLinks.forEach((link) => link.addEventListener("click", (event) => {
        event.preventDefault();
        if (!leaveEditorAllowed()) return;
        showView(link.dataset.viewLink);
    }));
    window.addEventListener("hashchange", () => showView(location.hash.slice(1)));

    function leaveEditorAllowed() {
        const inEditor = !document.querySelector('[data-view="editor"]').hidden;
        if (!inEditor || !editorDirty) return true;
        if (!window.confirm("Quitter l’éditeur ? Les modifications non enregistrées seront perdues.")) return false;
        editorDirty = false;
        try { localStorage.removeItem("lenvers-admin-draft:" + (editingSlug || "nouvel-article")); } catch { /* stockage indisponible */ }
        return true;
    }

    async function requestJson(url, options = {}) {
        const response = await fetch(url, options);
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
            const error = new Error(result.error || `La requête a échoué (${response.status}).`);
            // Gardés pour les cas particuliers (ex. 409 : article modifié par quelqu'un d'autre).
            error.status = response.status;
            error.body = result;
            throw error;
        }
        return result;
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
        // Introduction (sans titre) ou ancien titre par défaut « À retenir » : paragraphes seuls.
        return sections.map((section) => {
            const titre = String(section.titre || "").trim();
            const body = section.paragraphes.join("\n\n");
            return titre && titre !== "À retenir" ? `## ${titre}\n${body}` : body;
        }).join("\n\n\n");
    }

    // Un intertitre : ligne précédée de « ## », ou ligne courte sans ponctuation finale
    // directement suivie de son paragraphe (cas où les « ## » ont été effacés à la relecture).
    function looksLikeHeading(line) {
        return line.length >= 3 && line.length <= 100 && !/[.,;:…]$/.test(line);
    }

    function parseSections(value) {
        const sections = [];
        let current = null;
        const chunks = value.replace(/\r\n?/g, "\n").trim().split(/\n\s*\n/);
        chunks.forEach((chunk) => {
            const lines = chunk.split("\n").map((line) => line.trim()).filter(Boolean);
            if (!lines.length) return;
            let titre = null;
            if (/^#{1,3}\s*/.test(lines[0])) titre = lines.shift().replace(/^#{1,3}\s*/, "").trim();
            else if (lines.length > 1 && looksLikeHeading(lines[0])) titre = lines.shift();
            if (titre) {
                current = { titre, paragraphes: [] };
                sections.push(current);
            }
            if (!lines.length) return;
            if (!current) {
                // Texte avant le premier intertitre : introduction, sans titre.
                current = { titre: "", paragraphes: [] };
                sections.push(current);
            }
            // Liste à puces (lignes « * », « - » ou « • ») : les retours à la ligne sont gardés,
            // sinon les lignes d'un même paragraphe sont recollées.
            const isList = lines.some((line) => /^[*\-•]\s+\S/.test(line));
            current.paragraphes.push(lines.join(isList ? "\n" : " "));
        });

        const complete = sections.filter((section, index) => (section.titre || index === 0) && section.paragraphes.length);
        if (!complete.length) {
            throw new Error("Ajoute au moins un titre de partie et un paragraphe.");
        }
        return complete;
    }

    // ── Éditeur : aperçu de la photo, compteurs de caractères, état « modifié » ──
    // Cadrage : le point choisi est noté à la fin de l'adresse (« #cadrage=50-30 »).
    const focusPicker = document.getElementById("focus-picker");
    const focusImage = document.getElementById("focus-img");
    const focusDot = document.getElementById("focus-dot");
    const FOCUS = /#cadrage=(\d{1,3})-(\d{1,3})$/;
    function updateFocusPicker(valid) {
        if (!focusPicker) return;
        focusPicker.hidden = !valid;
        if (!valid) return;
        const value = fields.image.value.trim();
        const source = value.replace(FOCUS, "");
        if (focusImage.getAttribute("src") !== source) focusImage.src = source;
        const [, x = 50, y = 50] = value.match(FOCUS) || [];
        focusDot.style.left = `${x}%`;
        focusDot.style.top = `${y}%`;
    }
    function setFocus(suffix) {
        fields.image.value = fields.image.value.trim().replace(FOCUS, "") + suffix;
        fields.image.dispatchEvent(new Event("input", { bubbles: true }));
        updateImagePreview();
        editorDirty = true;
    }
    function pickFocusAt(clientX, clientY) {
        const box = focusImage.getBoundingClientRect();
        // Photo pas encore chargée (taille nulle) : on ignore le clic plutôt que d'écrire un cadrage faux.
        if (!box.width || !box.height) return;
        const percent = (value) => Math.round(Math.min(1, Math.max(0, value)) * 100);
        setFocus(`#cadrage=${percent((clientX - box.left) / box.width)}-${percent((clientY - box.top) / box.height)}`);
    }
    // « pointerdown » couvre souris et tactile (sur mobile le simple clic est parfois avalé).
    focusImage?.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        pickFocusAt(event.clientX, event.clientY);
    });
    document.getElementById("focus-reset")?.addEventListener("click", () => setFocus(""));

    function updateImagePreview() {
        let valid = false;
        try { valid = new URL(fields.image.value.trim()).protocol === "https:"; } catch { valid = false; }
        imagePreview.hidden = !valid;
        imagePreviewEmpty.hidden = valid;
        updateFocusPicker(valid);
        if (valid && imagePreview.getAttribute("src") !== fields.image.value.trim()) imagePreview.src = fields.image.value.trim();
        if (!valid) imagePreview.removeAttribute("src");
    }
    imagePreview.addEventListener("error", () => {
        imagePreview.hidden = true;
        imagePreviewEmpty.hidden = false;
        imagePreviewEmpty.textContent = "Image introuvable à cette adresse";
    });
    imagePreview.addEventListener("load", () => { imagePreviewEmpty.textContent = "Aucune photo"; });
    fields.image.addEventListener("input", updateImagePreview);

    const counters = [...document.querySelectorAll("[data-count-for]")].map((counter) => {
        const input = document.getElementById(counter.dataset.countFor);
        const update = () => {
            const max = Number(input.maxLength);
            counter.textContent = `${input.value.length} / ${max}`;
            counter.classList.toggle("is-near", input.value.length > max * 0.9);
        };
        input.addEventListener("input", update);
        return update;
    });
    const refreshCounters = () => counters.forEach((update) => update());

    form.addEventListener("input", () => { editorDirty = true; });

    // ── Intertitres : bouton d'insertion et plan de l'article visible sous le texte ──
    const contentOutline = document.getElementById("content-outline");
    const insertHeadingButton = document.getElementById("insert-heading");

    function updateOutline() {
        let sections = [];
        try { sections = parseSections(fields.content.value); } catch { sections = []; }
        const hasIntro = sections.length > 0 && !sections[0].titre;
        const headings = sections.map((section) => section.titre).filter(Boolean);
        contentOutline.classList.toggle("is-empty", headings.length === 0);
        contentOutline.textContent = headings.length
            ? `Plan : ${hasIntro ? "introduction · " : ""}${headings.length} intertitre${headings.length > 1 ? "s" : ""} — ${headings.join(" · ")}`
            : (fields.content.value.trim() ? "Aucun intertitre : le texte s’affichera d’un seul bloc, sans titre." : "");
    }

    fields.content.addEventListener("input", updateOutline);

    insertHeadingButton.addEventListener("click", () => {
        const area = fields.content;
        const before = area.value.slice(0, area.selectionStart);
        const after = area.value.slice(area.selectionEnd);
        const prefix = before.trim() ? (before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n") : "";
        const insert = `${prefix}## `;
        area.value = before + insert + "Intertitre\n" + after;
        const start = before.length + insert.length;
        area.focus();
        area.setSelectionRange(start, start + "Intertitre".length);
        editorDirty = true;
        updateOutline();
    });

    function openEditor(article = null) {
        showView("editor");
        refreshCounters();
        updateImagePreview();
        updateOutline();
        editorDirty = false;
        if (autosaveNote) autosaveNote.textContent = "";
        // Brouillon non enregistré gardé sur cet appareil ? On propose de le reprendre.
        offerDraft(article);
        renderChecks();
    }

    // ── Encadrés : titre + texte, affichés en bas de l'article (un ou plusieurs) ──
    const boxList = document.getElementById("box-list");
    const addBoxButton = document.getElementById("add-box");

    function addBoxEditor(box = { titre: "", paragraphes: [] }, { focus = false } = {}) {
        const editor = document.createElement("fieldset");
        editor.className = "admin-box-editor";
        const legend = document.createElement("legend");
        legend.className = "visually-hidden";
        legend.textContent = "Encadré";
        const head = document.createElement("div");
        head.className = "admin-box-head";
        const title = Object.assign(document.createElement("input"), {
            type: "text", maxLength: 160, className: "admin-box-title",
            placeholder: "Titre de l’encadré (ex. Repères, Chiffres clés)", value: box.titre || ""
        });
        title.setAttribute("aria-label", "Titre de l’encadré");
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "admin-box-remove";
        remove.textContent = "Retirer";
        remove.addEventListener("click", () => {
            if ((title.value.trim() || text.value.trim()) && !window.confirm("Retirer cet encadré ?")) return;
            editor.remove();
            editorDirty = true;
        });
        head.append(title, remove);
        const text = Object.assign(document.createElement("textarea"), {
            rows: 4, className: "admin-box-text",
            placeholder: "Texte de l’encadré. Une ligne vide entre deux paragraphes. Gras, italique, liens, listes (« - » ou « 1. ») fonctionnent aussi.",
            value: (box.paragraphes || []).join("\n\n")
        });
        text.setAttribute("aria-label", "Texte de l’encadré");
        // Outils propres à l'encadré : photo, et membre de l'équipe (« qui a fait quoi »).
        const tools = document.createElement("div");
        tools.className = "admin-box-tools";
        const picker = Object.assign(document.createElement("input"), {
            type: "file", accept: "image/jpeg,image/png,image/webp,image/avif", className: "visually-hidden"
        });
        let pickerMode = "image";
        const makeTool = (label, hint, mode) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "admin-button is-secondary admin-insert-heading";
            button.textContent = label;
            button.title = hint;
            button.addEventListener("click", () => {
                pickerMode = mode;
                picker.accept = mode === "video"
                    ? "video/mp4,video/webm,video/quicktime"
                    : "image/jpeg,image/png,image/webp,image/avif";
                picker.click();
            });
            return button;
        };
        tools.append(
            makeTool("🖼 Photo", "Ajoute une photo dans l’encadré, à l’endroit du curseur.", "image"),
            makeTool("🎬 Vidéo", "Ajoute une vidéo dans l’encadré (fichier de 150 Mo max). Pour YouTube ou Vimeo, écris plutôt : [video] lien | Légende", "video"),
            makeTool("🎞 Miniature", "Ajoute une image de couverture à la vidéo de l’encadré (celle où se trouve le curseur, sinon la dernière).", "miniature"),
            (() => {
                // Réglage de la miniature : format de la vidéo et partie de l'image gardée visible.
                const button = document.createElement("button");
                button.type = "button";
                button.className = "admin-button is-secondary admin-insert-heading";
                button.textContent = "📐 Format";
                button.title = "Règle le format de la vidéo (paysage, vertical, carré) et le cadrage de sa miniature.";
                button.addEventListener("click", () => {
                    const lines = text.value.split("\n");
                    const isVideo = (line) => /^\s*\[video\]/i.test(line);
                    const cursorLine = text.value.slice(0, text.selectionStart).split("\n").length - 1;
                    const target = isVideo(lines[cursorLine] || "") ? cursorLine : lines.map(isVideo).lastIndexOf(true);
                    const parts = target === -1 ? [] : lines[target].split("|").map((part) => part.trim());
                    const last = parts.length > 2 ? parts[parts.length - 1] : "";
                    if (!/^https?:\/\//i.test(last)) {
                        setStatus("Ajoute d’abord une miniature à la vidéo (bouton 🎞 Miniature), puis règle son format.", "error");
                        return;
                    }
                    const formats = { 1: "16-9", 2: "9-16", 3: "1-1", 4: "4-3" };
                    const formatAnswer = window.prompt("Format de la vidéo :\n1 = paysage (16:9)\n2 = vertical, type téléphone (9:16)\n3 = carré (1:1)\n4 = 4:3", "1");
                    if (formatAnswer === null) return;
                    const format = formats[formatAnswer.trim()];
                    if (!format) {
                        setStatus("Format inconnu : tape 1, 2, 3 ou 4.", "error");
                        return;
                    }
                    const focuses = { 1: "50-15", 2: "50-50", 3: "50-85", 4: "15-50", 5: "85-50" };
                    const focusAnswer = window.prompt("Partie de la miniature à garder visible :\n1 = haut\n2 = centre\n3 = bas\n4 = gauche\n5 = droite", "2");
                    if (focusAnswer === null) return;
                    const focus = focuses[focusAnswer.trim()];
                    if (!focus) {
                        setStatus("Cadrage inconnu : tape un chiffre de 1 à 5.", "error");
                        return;
                    }
                    parts[parts.length - 1] = `${last.split("#")[0]}#format=${format}&cadrage=${focus}`;
                    lines[target] = parts.join(" | ");
                    text.value = lines.join("\n");
                    text.dispatchEvent(new Event("input", { bubbles: true }));
                    editorDirty = true;
                    setStatus("Format et cadrage de la vidéo enregistrés. Enregistre l’article pour les voir sur le site.");
                });
                return button;
            })(),
            makeTool("👤 Qui a fait quoi", "Ajoute une personne de l’équipe : sa photo, son nom et ce qu’elle a fait. Ajoutes-en plusieurs à la suite, elles s’affichent côte à côte.", "membre"),
            picker
        );
        picker.addEventListener("change", async () => {
            const file = picker.files[0];
            if (!file) return;
            const start = text.selectionStart;
            const end = text.selectionEnd;
            try {
                if (pickerMode === "video") {
                    if (file.size > 150 * 1024 * 1024) {
                        throw new Error("Vidéo trop lourde (150 Mo max). Garde un extrait court, ou mets-la sur YouTube et écris : [video] lien | Légende");
                    }
                    setStatus("Envoi de la vidéo…");
                    const videoUrl = await uploadInlineMedia(file, "video");
                    insertBlockLine(text, start, end, `[video] ${videoUrl} | Légende de la vidéo`, "Légende de la vidéo");
                    setStatus("Vidéo ajoutée dans l’encadré. Remplace la légende, ou laisse vide pour aucune.");
                    return;
                }
                const url = await uploadInlineImage(file);
                if (pickerMode === "miniature") {
                    // Vidéo visée : la ligne [video] sous le curseur, sinon la dernière de l'encadré.
                    const lines = text.value.split("\n");
                    const isVideo = (line) => /^\s*\[video\]/i.test(line);
                    const cursorLine = text.value.slice(0, start).split("\n").length - 1;
                    const target = isVideo(lines[cursorLine] || "") ? cursorLine : lines.map(isVideo).lastIndexOf(true);
                    if (target === -1) throw new Error("Ajoute d’abord une vidéo dans l’encadré, puis sa miniature.");
                    const parts = lines[target].split("|").map((part) => part.trim());
                    if (parts.length > 2 && /^https?:\/\//i.test(parts[parts.length - 1])) parts.pop();
                    if (parts.length < 2) parts.push("");
                    parts.push(url);
                    lines[target] = parts.join(" | ");
                    text.value = lines.join("\n");
                    text.dispatchEvent(new Event("input", { bubbles: true }));
                    editorDirty = true;
                    setStatus("Miniature ajoutée à la vidéo.");
                    return;
                }
                const line = pickerMode === "membre"
                    ? `[membre] ${url} | Prénom Nom | Ce qu’il ou elle a fait`
                    : `[image] ${url} | Légende de la photo`;
                const select = pickerMode === "membre" ? "Prénom Nom" : "Légende de la photo";
                insertBlockLine(text, start, end, line, select);
                setStatus(pickerMode === "membre"
                    ? "Personne ajoutée. Remplace le nom et le rôle."
                    : "Photo ajoutée dans l’encadré. Remplace la légende, ou laisse vide pour aucune.");
            } catch (error) {
                setStatus(error.message, "error");
            } finally {
                picker.value = "";
            }
        });
        editor.append(legend, head, tools, text);
        boxList.append(editor);
        if (focus) title.focus();
        return editor;
    }

    function readBoxes() {
        return [...boxList.querySelectorAll(".admin-box-editor")].map((editor) => {
            const titre = editor.querySelector(".admin-box-title").value.trim();
            const paragraphes = editor.querySelector(".admin-box-text").value.replace(/\r\n?/g, "\n").trim()
                .split(/\n\s*\n/).map((paragraph) => (/^\s*(?:[*\-•]|\d{1,3}[.)])\s+\S/m.test(paragraph)
                    // Liste à puces : une ligne par élément ; sinon les lignes sont recollées.
                    ? paragraph.split("\n").map((line) => line.trim()).filter(Boolean).join("\n")
                    : paragraph.replace(/\s*\n\s*/g, " ").trim())).filter(Boolean);
            return { titre, paragraphes, encadre: true };
        }).filter((box) => box.paragraphes.length);
    }

    // ── Travail à plusieurs sur un même article (ex. un direct) ──
    // Blocs mis dans la même forme que ceux que produit l'éditeur, pour pouvoir les comparer.
    function normalizeBox(box) {
        const paragraphes = (box.paragraphes || []).join("\n\n").replace(/\r\n?/g, "\n").trim()
            .split(/\n\s*\n/).map((paragraph) => (/^\s*(?:[*\-•]|\d{1,3}[.)])\s+\S/m.test(paragraph)
                ? paragraph.split("\n").map((line) => line.trim()).filter(Boolean).join("\n")
                : paragraph.replace(/\s*\n\s*/g, " ").trim())).filter(Boolean);
        return { titre: String(box.titre || "").trim(), paragraphes, encadre: true };
    }
    function normalizeSections(sections) {
        const text = (sections || []).filter((section) => !section.encadre);
        let parsed;
        try {
            parsed = text.length ? parseSections(serializeSections(text)) : [];
        } catch {
            parsed = text.map((section) => ({ titre: String(section.titre || ""), paragraphes: section.paragraphes || [] }));
        }
        return parsed.concat((sections || []).filter((section) => section.encadre).map(normalizeBox)
            .filter((box) => box.paragraphes.length));
    }
    const normalizeImage = (value) => {
        try { return new URL(String(value || "").trim()).href; } catch { return String(value || "").trim(); }
    };
    // Champs comparables d'un article enregistré (mêmes noms que ceux envoyés au serveur).
    function savedFields(article) {
        return {
            title: article.titre || "", deck: article.desc || "", image: normalizeImage(article.image),
            alt: article.alt || "", credit: article.imageCredit || "", author: article.author || "",
            categoryKey: article.categoryKey || "", type: article.type || "", headline: article.sortOrder < 0
        };
    }
    function baseSnapshot(article) {
        return { updatedAt: article.updatedAt || null, fields: savedFields(article), sections: normalizeSections(article.sections) };
    }

    // Fusion à trois des blocs : base (version ouverte), mine (éditeur), theirs (dernière version enregistrée).
    // Les ajouts des deux côtés sont gardés ; un bloc modifié d'un seul côté prend la modification.
    // Renvoie null si les deux ont modifié (ou l'un supprimé, l'autre modifié) le même bloc.
    function mergeSections(base, mine, theirs) {
        const idsOf = (list) => {
            const seen = new Map();
            return list.map((section) => {
                const key = `${section.encadre ? "encadre:" : ""}${String(section.titre || "").trim()}`;
                const count = seen.get(key) || 0;
                seen.set(key, count + 1);
                return `${key}#${count}`;
            });
        };
        const indexOf = (list) => {
            const ids = idsOf(list);
            return new Map(ids.map((id, i) => [id, { section: list[i], json: JSON.stringify(list[i]) }]));
        };
        const b = indexOf(base);
        const m = indexOf(mine);
        const t = indexOf(theirs);
        const result = [];
        for (const [id, their] of t) {
            const old = b.get(id);
            const own = m.get(id);
            if (!own) {
                if (!old) result.push({ id, section: their.section, theirsOnly: true }); // ajouté par l'autre
                else if (their.json !== old.json) return null; // supprimé ici, modifié par l'autre
                continue; // supprimé ici, intact chez l'autre : on le retire
            }
            if (!old) {
                // Même titre ajouté des deux côtés (ex. deux « 15 h 02 ») : on garde le sien ici,
                // le nôtre est ajouté plus bas s'il est différent.
                result.push({ id, section: their.section, theirsOnly: own.json !== their.json });
                continue;
            }
            if (own.json === old.json || own.json === their.json) result.push({ id, section: their.section });
            else if (their.json === old.json) result.push({ id, section: own.section });
            else return null; // modifié des deux côtés
        }
        const mineIds = idsOf(mine);
        for (let i = 0; i < mineIds.length; i += 1) {
            const id = mineIds[i];
            const own = m.get(id);
            const old = b.get(id);
            const their = t.get(id);
            if (old) {
                if (!their && own.json !== old.json) return null; // supprimé par l'autre, modifié ici
                continue; // déjà traité (ou suppression de l'autre respectée)
            }
            if (their && their.json === own.json) continue; // même ajout des deux côtés
            // Notre ajout : juste après le bloc qui le précède dans notre texte (et après les ajouts
            // de l'autre qui le suivent), sinon au début.
            let position = 0;
            for (let j = i - 1; j >= 0; j -= 1) {
                let at = -1;
                result.forEach((entry, k) => { if (entry.id === mineIds[j] || entry.id === `${mineIds[j]}+ici`) at = k; });
                if (at !== -1) { position = at + 1; break; }
            }
            while (result[position]?.theirsOnly) position += 1;
            result.splice(position, 0, { id: their ? `${id}+ici` : id, section: own.section });
        }
        return result.map((entry) => entry.section);
    }

    // Article prêt à renvoyer : nos changements + ceux enregistrés entre-temps par quelqu'un d'autre.
    // Null si les mêmes champs ou les mêmes blocs ont été modifiés des deux côtés.
    function mergeWithLatest(base, mine, latest) {
        const theirs = savedFields(latest);
        const ours = {
            title: mine.title, deck: mine.deck, image: normalizeImage(mine.image), alt: mine.alt,
            credit: mine.credit || "", author: mine.author || "", categoryKey: mine.categoryKey,
            type: mine.type, headline: mine.headline === true
        };
        const same = (x, y) => (typeof x === "string" ? x.trim() : x) === (typeof y === "string" ? y.trim() : y);
        const fields = {};
        for (const key of Object.keys(ours)) {
            const old = base.fields[key];
            if (same(ours[key], old) || same(ours[key], theirs[key])) fields[key] = theirs[key];
            else if (same(theirs[key], old)) fields[key] = ours[key];
            else return null;
        }
        if (mine.author === undefined) delete fields.author; // pas de champ « Signé par » : on n'y touche pas
        const sections = mergeSections(base.sections, mine.sections, normalizeSections(latest.sections));
        return sections ? { ...mine, ...fields, sections } : null;
    }

    addBoxButton.addEventListener("click", () => {
        addBoxEditor(undefined, { focus: true });
        editorDirty = true;
    });

    // ── Liens hypertexte : [mots du lien](https://adresse) ──
    // Le bouton agit sur le dernier champ de texte utilisé (contenu ou encadré).
    const insertLinkButton = document.getElementById("insert-link");
    let lastTextArea = fields.content;
    // Dernier champ de texte touché : au focus, à la sélection, à la frappe ou au clic.
    ["focusin", "select", "keyup", "mouseup", "input"].forEach((type) => form.addEventListener(type, (event) => {
        if (event.target === fields.content || event.target.classList?.contains("admin-box-text")) lastTextArea = event.target;
    }));

    function normalizeLink(value) {
        let url = String(value || "").trim();
        if (!url) return null;
        if (!/^https?:\/\//i.test(url) && /^[\w-]+(\.[\w-]+)+/.test(url)) url = `https://${url}`;
        try {
            const parsed = new URL(url);
            return /^https?:$/.test(parsed.protocol) ? parsed.href : null;
        } catch {
            return null;
        }
    }

    // ── Gras **mots** et italique *mots* ──
    // Entoure la sélection (sans ses espaces de bord) ; si elle est déjà entourée, retire la mise en forme.
    // Sans sélection, insère un texte d'exemple sélectionné, à remplacer en tapant.
    function toggleFormat(area, marker, placeholder) {
        let start = area.selectionStart;
        let end = area.selectionEnd;
        const value = area.value;
        while (start < end && /\s/.test(value[start])) start += 1;
        while (end > start && /\s/.test(value[end - 1])) end -= 1;
        const size = marker.length;
        // Astérisques collés à la sélection : « **mot** » (2) est en gras, « *mot* » (1) en italique,
        // « ***mot*** » (3) les deux. Gras présent si 2 ou plus, italique si nombre impair.
        let runBefore = 0;
        while (value[start - 1 - runBefore] === "*") runBefore += 1;
        let runAfter = 0;
        while (value[end + runAfter] === "*") runAfter += 1;
        const wrapped = size === 2
            ? runBefore >= 2 && runAfter >= 2
            : runBefore % 2 === 1 && runAfter % 2 === 1;
        if (start < end && wrapped) {
            area.value = value.slice(0, start - size) + value.slice(start, end) + value.slice(end + size);
            area.setSelectionRange(start - size, end - size);
        } else if (start < end) {
            const selected = value.slice(start, end);
            area.value = value.slice(0, start) + marker + selected + marker + value.slice(end);
            area.setSelectionRange(start + size, end + size);
        } else {
            area.value = value.slice(0, start) + marker + placeholder + marker + value.slice(start);
            area.setSelectionRange(start + size, start + size + placeholder.length);
        }
        area.focus();
        area.dispatchEvent(new Event("input", { bubbles: true }));
        editorDirty = true;
    }
    const formatTarget = () => (lastTextArea && document.body.contains(lastTextArea) ? lastTextArea : fields.content);
    document.getElementById("insert-bold")?.addEventListener("click", () => toggleFormat(formatTarget(), "**", "texte en gras"));
    document.getElementById("insert-italic")?.addEventListener("click", () => toggleFormat(formatTarget(), "*", "texte en italique"));
    // Raccourcis clavier dans le contenu et les encadrés : Ctrl+B (gras), Ctrl+I (italique) ; ⌘ sur Mac.
    form.addEventListener("keydown", (event) => {
        const area = event.target;
        if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
        if (area !== fields.content && !area.classList?.contains("admin-box-text")) return;
        const key = event.key.toLowerCase();
        if (key !== "b" && key !== "i") return;
        event.preventDefault();
        lastTextArea = area;
        if (key === "b") toggleFormat(area, "**", "texte en gras");
        else toggleFormat(area, "*", "texte en italique");
    });

    insertLinkButton.addEventListener("click", () => {
        const area = lastTextArea && document.body.contains(lastTextArea) ? lastTextArea : fields.content;
        const start = area.selectionStart;
        const end = area.selectionEnd;
        const selected = area.value.slice(start, end).trim();
        const answer = window.prompt(selected ? `Adresse du lien pour « ${selected.slice(0, 60)} » :` : "Adresse du lien (https://…) :", "https://");
        if (answer === null) return;
        const url = normalizeLink(answer);
        if (!url) {
            setStatus("Adresse de lien invalide : elle doit commencer par https:// (ou http://).", "error");
            return;
        }
        const label = selected || "texte du lien";
        const insert = `[${label}](${url})`;
        area.value = area.value.slice(0, start) + insert + area.value.slice(end);
        area.focus();
        // Sans sélection, on sélectionne « texte du lien » pour le remplacer directement.
        if (selected) area.setSelectionRange(start + insert.length, start + insert.length);
        else area.setSelectionRange(start + 1, start + 1 + label.length);
        area.dispatchEvent(new Event("input", { bubbles: true }));
        editorDirty = true;
    });

    // ── Chiffre clé : « [chiffre] 42 % | légende », seul dans son paragraphe ──
    // Sélection éventuelle = la légende. Le chiffre d'exemple est sélectionné pour être remplacé.
    document.getElementById("insert-stat")?.addEventListener("click", () => {
        const area = fields.content;
        const start = area.selectionStart;
        const end = area.selectionEnd;
        const selected = area.value.slice(start, end).trim().replace(/\s+/g, " ");
        const before = area.value.slice(0, start).replace(/\s*$/, "");
        const after = area.value.slice(end).replace(/^\s*/, "");
        const value = "42 %";
        const line = `[chiffre] ${value} | ${selected || "ce que représente ce chiffre"}`;
        area.value = `${before}${before ? "\n\n" : ""}${line}${after ? "\n\n" : ""}${after}`;
        const lineStart = before.length + (before ? 2 : 0);
        area.focus();
        area.setSelectionRange(lineStart + 10, lineStart + 10 + value.length);
        area.dispatchEvent(new Event("input", { bubbles: true }));
        editorDirty = true;
    });

    // ── Mise à jour de direct : nouveau bloc horodaté à l'heure actuelle (Paris) ──
    document.getElementById("insert-update")?.addEventListener("click", () => {
        const area = fields.content;
        const start = area.selectionStart;
        const end = area.selectionEnd;
        const before = area.value.slice(0, start).replace(/\s*$/, "");
        const after = area.value.slice(end).replace(/^\s*/, "");
        // Heure de Paris, format « HH h MM ».
        const now = new Date();
        const parisHour = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })
            .format(now).replace(":", " h ");
        const placeholder = "Ce qu'il vient de se passer, en une phrase ou deux.";
        const block = `## ${parisHour}\n${placeholder}`;
        const gap = "\n\n";
        area.value = `${before}${before ? gap : ""}${block}${after ? gap : ""}${after}`;
        const blockStart = before.length + (before ? 2 : 0);
        // Sélectionne le texte-amorce pour qu'il soit remplacé en tapant directement.
        const textStart = blockStart + `## ${parisHour}\n`.length;
        area.focus();
        area.setSelectionRange(textStart, textStart + placeholder.length);
        area.dispatchEvent(new Event("input", { bubbles: true }));
        editorDirty = true;
    });

    // ── Tweet intégré : [tweet] texte | Nom (@handle) | date ──
    document.getElementById("insert-tweet")?.addEventListener("click", () => {
        const area = fields.content;
        const start = area.selectionStart;
        const end = area.selectionEnd;
        const selected = area.value.slice(start, end).trim().replace(/\s+/g, " ");
        const before = area.value.slice(0, start).replace(/\s*$/, "");
        const after = area.value.slice(end).replace(/^\s*/, "");
        // Date-heure du moment (Paris) comme amorce.
        const now = new Date();
        const dateLabel = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" }).format(now);
        const hourLabel = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(now).replace(":", " h ");
        const tweetText = selected || "Texte du tweet";
        const authorHint = "Prénom Nom (@handle)";
        const line = `[tweet] ${tweetText} | ${authorHint} | ${dateLabel}, ${hourLabel}`;
        const gap = "\n\n";
        area.value = `${before}${before ? gap : ""}${line}${after ? gap : ""}${after}`;
        const lineStart = before.length + (before ? 2 : 0);
        area.focus();
        // Si la sélection était vide, on sélectionne « Texte du tweet » pour être remplacé.
        // Sinon on sélectionne « Prénom Nom (@handle) ».
        if (selected) {
            const authorStart = lineStart + line.indexOf(authorHint);
            area.setSelectionRange(authorStart, authorStart + authorHint.length);
        } else {
            const textStart = lineStart + "[tweet] ".length;
            area.setSelectionRange(textStart, textStart + tweetText.length);
        }
        area.dispatchEvent(new Event("input", { bubbles: true }));
        editorDirty = true;
    });

    // Optimise puis envoie une photo ; renvoie son adresse publique.
    async function uploadInlineImage(file) {
        setStatus("Optimisation de la photo…");
        const light = await compressImage(file);
        setStatus("Envoi de la photo…");
        const formData = new FormData();
        formData.append("file", light);
        const result = await requestJson("/api/admin/images", { method: "POST", body: formData });
        return result.url;
    }

    // Insère une ligne dans son propre paragraphe à la position donnée, puis sélectionne « select ».
    function insertBlockLine(area, start, end, line, select) {
        const before = area.value.slice(0, start).replace(/\s*$/, "");
        const after = area.value.slice(end).replace(/^\s*/, "");
        const gap = "\n\n";
        area.value = `${before}${before ? gap : ""}${line}${after ? gap : ""}${after}`;
        const lineStart = before.length + (before ? 2 : 0);
        const selectStart = lineStart + line.indexOf(select);
        area.focus();
        area.setSelectionRange(selectStart, selectStart + select.length);
        area.dispatchEvent(new Event("input", { bubbles: true }));
        editorDirty = true;
    }

    // Bouton « 🖼 Photo » : envoie le fichier choisi, puis insère « [image] adresse | Légende » à l'endroit du curseur.
    const inlineImageFile = document.getElementById("inline-image-file");
    document.getElementById("insert-photo")?.addEventListener("click", () => inlineImageFile?.click());
    inlineImageFile?.addEventListener("change", async () => {
        const file = inlineImageFile.files[0];
        if (!file) return;
        const area = fields.content;
        // On garde la position du curseur, car l'envoi est asynchrone.
        const start = area.selectionStart;
        const end = area.selectionEnd;
        try {
            const url = await uploadInlineImage(file);
            insertBlockLine(area, start, end, `[image] ${url} | Légende de la photo`, "Légende de la photo");
            setStatus("Photo ajoutée dans le texte. Remplace la légende, ou laisse vide pour aucune.");
        } catch (error) {
            setStatus(error.message, "error");
        } finally {
            inlineImageFile.value = "";
        }
    });

    // Insère un bloc au curseur (positions « start/end » gardées pour les envois asynchrones).
    function insertBlock(area, start, end, line, selectText) {
        const before = area.value.slice(0, start).replace(/\s*$/, "");
        const after = area.value.slice(end).replace(/^\s*/, "");
        const gap = "\n\n";
        area.value = `${before}${before ? gap : ""}${line}${after ? gap : ""}${after}`;
        const lineStart = before.length + (before ? 2 : 0);
        area.focus();
        if (selectText && line.includes(selectText)) {
            const s = lineStart + line.indexOf(selectText);
            area.setSelectionRange(s, s + selectText.length);
        } else {
            const p = lineStart + line.length;
            area.setSelectionRange(p, p);
        }
        area.dispatchEvent(new Event("input", { bubbles: true }));
        editorDirty = true;
    }

    // Envoi d'un fichier vidéo vers le stockage, avec progression dans la barre d'état de l'éditeur.
    async function uploadInlineMedia(file, kind) {
        const { uploadUrl, publicUrl } = await requestJson("/api/admin/media/upload-url", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ kind, contentType: file.type, size: file.size })
        });
        await new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open("PUT", uploadUrl);
            xhr.setRequestHeader("Content-Type", file.type);
            xhr.upload.addEventListener("progress", (event) => {
                if (event.lengthComputable) setStatus(`Envoi de la vidéo… ${Math.round((event.loaded / event.total) * 100)} %`);
            });
            xhr.addEventListener("load", () => (xhr.status >= 200 && xhr.status < 300
                ? resolve()
                : reject(new Error(`Envoi refusé par le stockage (${xhr.status}).`))));
            xhr.addEventListener("error", () => reject(new Error("Envoi interrompu. Vérifie ta connexion.")));
            xhr.send(file);
        });
        return publicUrl;
    }

    // Bouton « 🎬 Vidéo » : envoie le fichier vidéo choisi, puis insère « [video] adresse | Légende ».
    const inlineVideoFile = document.getElementById("inline-video-file");
    document.getElementById("insert-video")?.addEventListener("click", () => inlineVideoFile?.click());
    inlineVideoFile?.addEventListener("change", async () => {
        const file = inlineVideoFile.files[0];
        if (!file) return;
        const area = fields.content;
        const start = area.selectionStart;
        const end = area.selectionEnd;
        if (file.size > 150 * 1024 * 1024) {
            setStatus("Vidéo trop lourde pour un bloc (150 Mo max). Garde un extrait court, ou mets-la sur YouTube et colle le lien.", "error");
            inlineVideoFile.value = "";
            return;
        }
        try {
            setStatus("Envoi de la vidéo…");
            const url = await uploadInlineMedia(file, "video");
            const caption = "Légende de la vidéo";
            insertBlock(area, start, end, `[video] ${url} | ${caption}`, caption);
            setStatus("Vidéo ajoutée dans le texte. Remplace la légende, ou laisse vide pour aucune.");
        } catch (error) {
            setStatus(error.message, "error");
        } finally {
            inlineVideoFile.value = "";
        }
    });

    // Bouton « 📺 X » : insère « [x] lien » ; il suffit de coller le lien du post X/Twitter.
    document.getElementById("insert-x")?.addEventListener("click", () => {
        const area = fields.content;
        const placeholder = "https://x.com/.../status/...";
        insertBlock(area, area.selectionStart, area.selectionEnd, `[x] ${placeholder}`, placeholder);
        setStatus("Colle le lien du tweet ou de la vidéo X à la place du texte sélectionné.");
    });

    // Bouton « 🔴 Live » : ajoute le lecteur du direct TOUT EN HAUT (un seul par article), puis sélectionne l'adresse à coller.
    document.getElementById("insert-live-video")?.addEventListener("click", () => {
        const area = fields.content;
        if (/\[direct-video\]/i.test(area.value)) {
            setStatus("Il y a déjà un lecteur de direct dans cet article (un seul est utilisé).", "error");
            const pos = area.value.search(/\[direct-video\]/i);
            area.focus();
            area.setSelectionRange(pos, area.value.indexOf("\n", pos) === -1 ? area.value.length : area.value.indexOf("\n", pos));
            return;
        }
        const placeholder = "COLLE-ICI-L-ADRESSE-DU-FLUX.m3u8";
        const line = `[direct-video] ${placeholder} | Vidéo du direct`;
        area.value = `${line}\n\n${area.value.replace(/^\s+/, "")}`;
        const start = line.indexOf(placeholder);
        area.focus();
        area.setSelectionRange(start, start + placeholder.length);
        area.dispatchEvent(new Event("input", { bubbles: true }));
        editorDirty = true;
        setStatus("Lecteur du direct ajouté en haut. Colle l'adresse du flux (.m3u8) à la place du texte sélectionné.");
    });

    // Bouton « 📎 À lire » : ouvre un sélecteur d'articles publiés ; insère « [lire] slug | Titre »
    // à l'endroit du curseur (encart « À lire en plus » qui mène vers l'article choisi).
    const readMorePicker = (() => {
        let dialog = null;
        let listEl = null;
        let searchEl = null;
        let emptyEl = null;
        let targetArea = null;
        let targetStart = 0;
        let targetEnd = 0;

        function pick(article) {
            insertBlock(targetArea, targetStart, targetEnd, `[lire] ${article.slug} | ${article.titre}`, null);
            dialog.close();
            setStatus("Encart « À lire en plus » inséré dans le texte.");
        }

        function renderList() {
            const query = (searchEl.value || "").trim().toLowerCase();
            const items = homeArticles
                .filter((article) => article.slug && article.isPublished !== false && article.slug !== editingSlug)
                .filter((article) => !query
                    || (article.titre || "").toLowerCase().includes(query)
                    || (article.categoryTitle || article.categorie || "").toLowerCase().includes(query))
                .slice(0, 40);
            listEl.textContent = "";
            items.forEach((article) => {
                const option = document.createElement("button");
                option.type = "button";
                option.className = "read-more-option";
                const title = document.createElement("span");
                title.className = "read-more-option-title";
                title.textContent = article.titre;
                const cat = document.createElement("span");
                cat.className = "read-more-option-cat";
                cat.textContent = article.categoryTitle || article.categorie || "";
                option.append(title, cat);
                option.addEventListener("click", () => pick(article));
                listEl.append(option);
            });
            emptyEl.hidden = items.length > 0;
        }

        function build() {
            dialog = document.createElement("dialog");
            dialog.className = "read-more-dialog";
            dialog.innerHTML = `
                <form method="dialog" class="read-more-head">
                    <strong>À lire en plus</strong>
                    <input type="search" class="read-more-search" placeholder="Chercher un article du site…" aria-label="Chercher un article">
                    <button class="admin-button is-secondary" value="cancel" type="submit">Fermer</button>
                </form>
                <div class="read-more-list"></div>
                <p class="read-more-empty admin-hint" hidden>Aucun article publié ne correspond.</p>`;
            document.body.append(dialog);
            listEl = dialog.querySelector(".read-more-list");
            searchEl = dialog.querySelector(".read-more-search");
            emptyEl = dialog.querySelector(".read-more-empty");
            searchEl.addEventListener("input", renderList);
        }

        return {
            open() {
                if (!dialog) build();
                targetArea = fields.content;
                targetStart = targetArea.selectionStart;
                targetEnd = targetArea.selectionEnd;
                searchEl.value = "";
                renderList();
                dialog.showModal();
                searchEl.focus();
            }
        };
    })();
    document.getElementById("insert-read-more")?.addEventListener("click", () => readMorePicker.open());

    // ── Citation mise en valeur : « > « texte » — Auteur », seule dans son paragraphe ──
    document.getElementById("insert-quote")?.addEventListener("click", () => {
        const area = fields.content;
        const start = area.selectionStart;
        const end = area.selectionEnd;
        const selected = area.value.slice(start, end).trim().replace(/^[«"“]\s*|\s*[»"”]$/g, "");
        const words = selected || "La phrase forte à mettre en avant";
        const before = area.value.slice(0, start).replace(/\s*$/, "");
        const after = area.value.slice(end).replace(/^\s*/, "");
        const quote = `> « ${words} » — Nom de la personne`;
        const gap = "\n\n";
        area.value = `${before}${before ? gap : ""}${quote}${after ? gap : ""}${after}`;
        const quoteStart = before.length + (before ? 2 : 0);
        area.focus();
        // Sélectionne le nom à remplacer (ou la citation si elle était vide).
        const nameStart = quoteStart + quote.indexOf("Nom de la personne");
        if (selected) area.setSelectionRange(nameStart, nameStart + "Nom de la personne".length);
        else area.setSelectionRange(quoteStart + 4, quoteStart + 4 + words.length);
        area.dispatchEvent(new Event("input", { bubbles: true }));
        editorDirty = true;
    });

    function resetEditor() {
        form.reset();
        editingSlug = null;
        editingBase = null;
        editorDirty = false;
        editorHeading.textContent = "Nouvel article";
        saveButton.textContent = "Créer l’article";
        imageFileName.textContent = "JPG, PNG, WebP ou AVIF · allégée automatiquement";
        uploadButton.disabled = true;
        boxList.replaceChildren();
        if (scheduleCard) scheduleCard.hidden = false;
        setScheduleMinimum();
        refreshCounters();
        updateImagePreview();
    }

    function fillEditor(article) {
        if (!leaveEditorAllowed()) return;
        resetEditor();
        editingSlug = article.slug;
        fields.title.value = article.titre;
        fields.deck.value = article.desc;
        categorySelect.value = article.categoryKey;
        fields.type.value = article.type;
        fields.image.value = article.image;
        fields.alt.value = article.alt;
        fields.credit.value = article.imageCredit || "";
        if (fields.author) fields.author.value = article.author || "";
        // La programmation concerne les brouillons ; un article déjà en ligne n'est pas reprogrammé ici.
        if (scheduleCard) scheduleCard.hidden = article.isPublished !== false;
        if (fields.schedule) fields.schedule.value = article.scheduledAt ? toLocalInput(article.scheduledAt) : "";
        if (fields.headline) fields.headline.checked = article.sortOrder < 0;
        fields.content.value = serializeSections(article.sections.filter((section) => !section.encadre));
        article.sections.filter((section) => section.encadre).forEach((box) => addBoxEditor(box));
        editingBase = baseSnapshot(article);
        const isDraft = article.isPublished === false;
        editorHeading.textContent = isDraft ? "Relire le brouillon" : "Modifier l’article";
        saveButton.textContent = "Enregistrer";
        openEditor(article);
        fields.title.focus({ preventScroll: true });
    }

    // Ouvre toujours la dernière version enregistrée : une collègue a pu modifier l'article
    // depuis le chargement de la liste (sinon on repartirait d'une vieille copie).
    async function openArticle(article) {
        if (!leaveEditorAllowed()) return;
        editorDirty = false; // déjà confirmé : fillEditor ne redemande pas
        let fresh = article;
        try {
            const articles = await reloadAdminArticles();
            fresh = articles.find((item) => item.slug === article.slug) || article;
        } catch { /* hors ligne : on ouvre la copie déjà chargée */ }
        fillEditor(fresh);
    }

    newArticleButton.addEventListener("click", () => {
        resetEditor();
        openEditor();
        fields.title.focus({ preventScroll: true });
    });

    // Ctrl + S (ou Cmd + S) enregistre l'article ouvert.
    document.addEventListener("keydown", (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s"
            && !document.querySelector('[data-view="editor"]').hidden) {
            event.preventDefault();
            form.requestSubmit(saveButton);
        }
    });

    const dateLabel = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" });

    document.querySelectorAll("[data-filter]").forEach((button) => {
        button.addEventListener("click", () => {
            listFilter = button.dataset.filter;
            document.querySelectorAll("[data-filter]").forEach((other) =>
                other.setAttribute("aria-pressed", String(other === button)));
            renderArticles();
        });
    });

    function renderArticles() {
        const drafts = homeArticles.filter((article) => article.isPublished === false).length;
        document.getElementById("count-all").textContent = homeArticles.length;
        document.getElementById("count-drafts").textContent = drafts;
        document.getElementById("count-published").textContent = homeArticles.length - drafts;
        navDrafts.hidden = drafts === 0;
        navDrafts.textContent = drafts;
        navDrafts.setAttribute("aria-label", `${drafts} brouillon(s) à relire`);

        const query = filter.value.trim().toLocaleLowerCase("fr");
        const articles = homeArticles.filter((article) => {
            const isDraft = article.isPublished === false;
            if (listFilter === "drafts" && !isDraft) return false;
            if (listFilter === "published" && isDraft) return false;
            return `${article.titre} ${article.categorie} ${article.categoryTitle || ""}`.toLocaleLowerCase("fr").includes(query);
        });
        count.textContent = `${articles.length} article${articles.length > 1 ? "s" : ""}`;
        list.replaceChildren();

        if (!articles.length) {
            const empty = document.createElement("p");
            empty.className = "admin-empty";
            empty.textContent = !homeArticles.length ? "Aucun article pour le moment. Crée le premier avec « Nouvel article »."
                : query ? "Aucun article ne correspond à la recherche."
                : listFilter === "drafts" ? "Aucun brouillon à relire."
                : "Aucun article publié.";
            list.append(empty);
            return;
        }

        articles.forEach((article) => {
            const isDraft = article.isPublished === false;
            const item = document.createElement("article");
            item.className = "admin-article";
            item.classList.toggle("is-draft", isDraft);
            const thumb = document.createElement("div");
            thumb.className = "admin-article-thumb";
            if (article.image) {
                const img = document.createElement("img");
                img.src = article.image;
                img.alt = "";
                img.loading = "lazy";
                img.addEventListener("error", () => img.remove());
                thumb.append(img);
            }
            const copy = document.createElement("div");
            copy.className = "admin-article-copy";
            const category = document.createElement("span");
            category.className = "admin-article-category";
            category.textContent = article.categoryTitle || article.categorie;
            if (isDraft) {
                const badge = document.createElement("span");
                badge.className = "admin-draft-badge";
                badge.textContent = article.generatedBy ? "Brouillon IA" : "Brouillon";
                category.append(" ", badge);
                if (article.scheduledAt) {
                    const planned = document.createElement("span");
                    planned.className = "admin-scheduled-badge";
                    planned.textContent = `Programmé · ${scheduleLabel.format(new Date(article.scheduledAt))}`;
                    badge.replaceWith(planned);
                }
            }
            const title = document.createElement("h3");
            const titleButton = document.createElement("button");
            titleButton.type = "button";
            titleButton.className = "admin-article-open";
            titleButton.textContent = article.titre;
            titleButton.addEventListener("click", () => openArticle(article));
            title.append(titleButton);
            copy.append(category, title);
            const meta = document.createElement("p");
            meta.className = "admin-article-meta";
            const parts = [article.type];
            if (article.date) {
                const date = new Date(article.date);
                if (!Number.isNaN(date.getTime())) parts.push(dateLabel.format(date));
            }
            meta.textContent = parts.filter(Boolean).join(" · ");
            copy.append(meta);
            if (article.sourceUrl) {
                const source = document.createElement("a");
                source.className = "admin-article-source";
                source.href = article.sourceUrl;
                source.target = "_blank";
                source.rel = "noopener noreferrer";
                let host = "";
                try { host = new URL(article.sourceUrl).hostname; } catch { /* lien mal formé */ }
                source.textContent = `Source : ${article.sourceName || host || "lien d’origine"}`;
                copy.append(source);
            }

            const actions = document.createElement("div");
            actions.className = "admin-article-actions";
            const editButton = document.createElement("button");
            editButton.type = "button";
            editButton.textContent = isDraft ? "Relire" : "Modifier";
            editButton.addEventListener("click", () => openArticle(article));
            const publishButton = document.createElement("button");
            publishButton.type = "button";
            publishButton.className = isDraft ? "publish-article" : "unpublish-article";
            publishButton.textContent = isDraft ? (article.scheduledAt ? "Publier maintenant" : "Publier") : "Dépublier";
            publishButton.addEventListener("click", () => setPublished(article, isDraft, publishButton));
            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "delete-article";
            deleteButton.textContent = "Supprimer";
            deleteButton.addEventListener("click", () => deleteArticle(article));
            actions.append(editButton, publishButton);
            if (!isDraft) {
                // Un brouillon n'est pas visible sur le site public : pas de lien « Voir ».
                const viewLink = document.createElement("a");
                viewLink.className = "admin-button is-secondary";
                viewLink.href = `article.html?slug=${encodeURIComponent(article.slug)}`;
                viewLink.target = "_blank";
                viewLink.rel = "noopener";
                viewLink.textContent = "Voir";
                viewLink.setAttribute("aria-label", `Voir l’article : ${article.titre}`);
                actions.append(viewLink);
                const notifyButton = document.createElement("button");
                notifyButton.type = "button";
                notifyButton.className = "notify-article";
                notifyButton.textContent = "Notifier";
                notifyButton.title = "Envoyer une alerte sur les téléphones des lecteurs abonnés";
                notifyButton.addEventListener("click", () => notifyReaders(article, notifyButton));
                actions.append(notifyButton);
            }
            actions.append(deleteButton);
            item.append(thumb, copy, actions);
            list.append(item);
        });
    }

    // Alerte (notification push) vers les lecteurs abonnés, pour un article publié.
    async function notifyReaders(article, button) {
        let info = null;
        try {
            info = await requestJson("/api/admin/push", { cache: "no-store" });
        } catch (error) {
            setStatus(error.message, "error");
            return;
        }
        if (info.migrationMissing) {
            setStatus(info.error, "error");
            return;
        }
        if (!info.configured) {
            setStatus(`Alertes non configurées sur le serveur : ${info.missing.join(", ")} manquant(s) dans Netlify.`, "error");
            return;
        }
        if (!info.subscribers) {
            setStatus("Aucun lecteur n’a encore activé les alertes : rien à envoyer pour le moment.", "error");
            return;
        }
        const count = info.subscribers;
        if (!window.confirm(`Envoyer une alerte pour « ${article.titre} » à ${count} appareil${count > 1 ? "s" : ""} ?

À réserver aux articles importants : trop d’alertes font fuir les lecteurs.`)) return;
        button.disabled = true;
        try {
            const result = await requestJson("/api/admin/push", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ slug: article.slug })
            });
            setStatus(`Alerte envoyée à ${result.sent} appareil${result.sent > 1 ? "s" : ""}.${result.failed ? ` ${result.failed} échec(s).` : ""}${result.removed ? ` ${result.removed} abonnement(s) expiré(s) retiré(s).` : ""}`);
        } catch (error) {
            setStatus(error.message, "error");
        } finally {
            button.disabled = false;
        }
    }

    function toRequestBody(article, overrides = {}) {
        return {
            slug: article.slug,
            categoryKey: article.categoryKey,
            type: article.type,
            title: article.titre,
            deck: article.desc,
            image: article.image,
            alt: article.alt,
            credit: article.imageCredit || "",
            sections: article.sections,
            ...overrides
        };
    }

    function replaceArticle(saved) {
        const index = homeArticles.findIndex((item) => item.slug === saved.slug);
        if (index !== -1) homeArticles.splice(index, 1, saved);
    }

    async function setPublished(article, publish, button) {
        if (!publish && !window.confirm(`Retirer « ${article.titre} » du site ? Il redeviendra un brouillon.`)) return;
        if (publish && !confirmPublication(publicationChecks({
            title: article.titre, deck: article.desc, categoryKey: article.categoryKey, image: article.image,
            alt: article.alt, credit: article.imageCredit || "", sections: article.sections || []
        }), article.titre)) return;
        button.disabled = true;
        try {
            // Publier/retirer ne change que l'état en ligne : si quelqu'un a modifié l'article depuis le
            // chargement de la liste, on repart de SA dernière version au lieu d'écraser son travail.
            let target = article;
            let saved;
            for (let attempt = 0; ; attempt += 1) {
                try {
                    saved = await requestJson(`/api/admin/articles/${encodeURIComponent(article.slug)}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(toRequestBody(target, { isPublished: publish, baseUpdatedAt: target.updatedAt || undefined }))
                    });
                    break;
                } catch (error) {
                    if (error.status !== 409 || !error.body?.latest || attempt >= 2) throw error;
                    target = error.body.latest;
                }
            }
            replaceArticle(saved);
            setStatus(publish ? `« ${saved.titre} » est publié sur le site.` : `« ${saved.titre} » est repassé en brouillon.`);
            renderArticles();
        } catch (error) {
            setStatus(error.message, "error");
            button.disabled = false;
        }
    }

    async function deleteArticle(article) {
        if (!window.confirm(`Supprimer « ${article.titre} » ?`)) return;
        try {
            await requestJson(`/api/admin/articles/${encodeURIComponent(article.slug)}`, { method: "DELETE" });
            homeArticles.splice(0, homeArticles.length,
                ...homeArticles.filter((item) => item.slug !== article.slug));
            setStatus("Article supprimé.");
            renderArticles();
            if (editingSlug === article.slug) resetEditor();
        } catch (error) {
            setStatus(error.message, "error");
        }
    }

    // Aperçu : l'article tel que les lecteurs le verront, dans un nouvel onglet, sans rien enregistrer.
    // Le contenu passe par le stockage local du navigateur (même site), jamais par le serveur.
    document.getElementById("preview-article")?.addEventListener("click", () => {
        let sections;
        try {
            sections = parseSections(fields.content.value).concat(readBoxes());
        } catch (error) {
            setStatus(error.message, "error");
            fields.content.focus();
            return;
        }
        const categoryKey = categorySelect.value;
        const category = mediaData[categoryKey];
        const existing = editingSlug ? homeArticles.find((article) => article.slug === editingSlug) : null;
        const preview = {
            slug: existing?.slug || "apercu",
            titre: fields.title.value.trim() || "Titre de l’article",
            desc: fields.deck.value.trim(),
            type: fields.type.value.trim(),
            categoryKey: categoryKey || "",
            categorie: category?.titre || "Rubrique",
            categoryTitle: category?.titre || "",
            image: fields.image.value.trim(),
            alt: fields.alt.value.trim(),
            imageCredit: fields.credit.value.trim() || null,
            sourceUrl: existing?.sourceUrl || null,
            sourceName: existing?.sourceName || null,
            generatedBy: existing?.generatedBy || null,
            dateISO: existing?.dateISO || new Date().toISOString(),
            author: fields.author?.value.trim() || null,
            sections
        };
        try {
            window.localStorage.setItem("lenvers-admin-preview", JSON.stringify({ article: preview, at: Date.now() }));
        } catch {
            setStatus("Aperçu impossible : le stockage du navigateur est désactivé.", "error");
            return;
        }
        window.open("/legacy/article.html?preview=1", "lenvers-apercu");
    });

    // ── Sauvegarde automatique : le texte en cours est gardé sur cet appareil toutes les secondes ──
    // (onglet fermé, coupure de réseau, mauvais clic : rien n'est perdu). Effacée une fois l'article enregistré.
    const DRAFT_PREFIX = "lenvers-admin-draft:";
    const autosaveNote = document.getElementById("admin-autosave");
    const draftBanner = document.getElementById("admin-draft-banner");
    const clockFormat = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const draftDayFormat = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
    const draftKey = (slug = editingSlug) => DRAFT_PREFIX + (slug || "nouvel-article");
    const readDraft = (slug) => {
        try { return JSON.parse(localStorage.getItem(draftKey(slug)) || "null"); } catch { return null; }
    };
    const clearDraft = (slug) => {
        try { localStorage.removeItem(draftKey(slug)); } catch { /* stockage indisponible */ }
        if (autosaveNote) autosaveNote.textContent = "";
    };
    const snapshotEditor = () => ({
        title: fields.title.value,
        deck: fields.deck.value,
        categoryKey: categorySelect.value,
        type: fields.type.value,
        image: fields.image.value,
        alt: fields.alt.value,
        credit: fields.credit.value,
        author: fields.author ? fields.author.value : "",
        content: fields.content.value,
        boxes: [...boxList.querySelectorAll(".admin-box-editor")].map((box) => ({
            titre: box.querySelector(".admin-box-title").value,
            texte: box.querySelector(".admin-box-text").value
        })),
        at: Date.now()
    });
    let draftTimer = 0;
    const saveDraft = () => {
        if (document.querySelector('[data-view="editor"]').hidden || !editorDirty) return;
        const snapshot = snapshotEditor();
        if (!snapshot.title.trim() && !snapshot.content.trim() && !snapshot.deck.trim()) return;
        // Version sur laquelle ce brouillon a été écrit : à sa reprise, l'enregistrement fusionnera
        // avec ce que d'autres ont publié depuis, au lieu de l'écraser.
        snapshot.slug = editingSlug || null;
        snapshot.base = editingBase;
        try {
            localStorage.setItem(draftKey(), JSON.stringify(snapshot));
            if (autosaveNote) autosaveNote.textContent = `Brouillon gardé sur cet appareil · ${clockFormat.format(new Date())}`;
        } catch {
            if (autosaveNote) autosaveNote.textContent = "Sauvegarde automatique impossible (stockage plein ou navigation privée)";
        }
    };
    form.addEventListener("input", () => {
        window.clearTimeout(draftTimer);
        draftTimer = window.setTimeout(saveDraft, 900);
        scheduleChecks();
    });
    // Dernière chance : la page se ferme pendant la frappe.
    window.addEventListener("pagehide", saveDraft);

    function applyDraft(draft) {
        fields.title.value = draft.title || "";
        fields.deck.value = draft.deck || "";
        if (draft.categoryKey && mediaData[draft.categoryKey]) categorySelect.value = draft.categoryKey;
        fields.type.value = draft.type || fields.type.value;
        fields.image.value = draft.image || "";
        fields.alt.value = draft.alt || "";
        fields.credit.value = draft.credit || "";
        if (fields.author) fields.author.value = draft.author || "";
        fields.content.value = draft.content || "";
        boxList.replaceChildren();
        (draft.boxes || []).forEach((box) => {
            addBoxEditor({ titre: box.titre || "", paragraphes: [] });
            const last = boxList.lastElementChild;
            if (last) last.querySelector(".admin-box-text").value = box.texte || "";
        });
        refreshCounters();
        updateImagePreview();
        updateOutline();
        // Le brouillon repart de la version sur laquelle il a été écrit : si d'autres ont enregistré
        // depuis, l'enregistrement fusionnera leurs changements avec les siens (rien n'est écrasé).
        if (editingSlug && draft.base && draft.slug === editingSlug) editingBase = draft.base;
        editorDirty = true;
        renderChecks();
    }

    // Blocs d'un brouillon, sous la même forme que ceux de l'éditeur.
    function draftSections(draft) {
        let text = [];
        try { text = parseSections(draft.content || ""); } catch { text = []; }
        return text.concat((draft.boxes || [])
            .map((box) => normalizeBox({ titre: box.titre, paragraphes: [box.texte || ""] }))
            .filter((box) => box.paragraphes.length));
    }

    // À l'ouverture de l'éditeur : un brouillon contenant des changements non enregistrés est proposé.
    function offerDraft(article) {
        if (!draftBanner) return;
        draftBanner.hidden = true;
        draftBanner.replaceChildren();
        const draft = readDraft();
        if (!draft) return;
        const current = snapshotEditor();
        const differs = ["title", "deck", "content", "image"].some((key) => (draft[key] || "").trim() !== (current[key] || "").trim());
        if (!differs) { clearDraft(); return; }
        if (article && draft.base && draft.slug === article.slug) {
            // Brouillon qui connaît sa version de départ : proposé s'il contient de vrais changements par
            // rapport à elle (même si quelqu'un a enregistré depuis : la fusion protège son travail).
            const ownEdits = JSON.stringify(draftSections(draft)) !== JSON.stringify(draft.base.sections)
                || ["title", "deck"].some((key) => (draft[key] || "").trim() !== (draft.base.fields[key] || "").trim())
                || normalizeImage(draft.image) !== draft.base.fields.image;
            if (!ownEdits) { clearDraft(); return; }
        } else {
            const newer = !article || !article.updatedAt || draft.at > Date.parse(article.updatedAt);
            if (!newer) return;
        }
        const text = document.createElement("span");
        text.textContent = `Un brouillon non enregistré du ${draftDayFormat.format(new Date(draft.at))} est gardé sur cet appareil.`;
        const restore = document.createElement("button");
        restore.type = "button";
        restore.className = "admin-button";
        restore.textContent = "Reprendre ce brouillon";
        restore.addEventListener("click", () => {
            applyDraft(draft);
            draftBanner.hidden = true;
            setStatus("Brouillon repris. Pense à enregistrer l’article.");
        });
        const ignore = document.createElement("button");
        ignore.type = "button";
        ignore.className = "admin-button is-secondary";
        ignore.textContent = "Ignorer";
        ignore.addEventListener("click", () => {
            clearDraft();
            draftBanner.hidden = true;
        });
        draftBanner.append(text, restore, ignore);
        draftBanner.hidden = false;
    }

    // ── Vérifications avant publication ──
    // ✗ bloquant, ⚠ à vérifier, ✓ bon. Affichées en direct dans l'éditeur, et rappelées avant de publier.
    const FREE_PHOTO_HOSTS = /(^|\.)(wikimedia\.org|pexels\.com|staticflickr\.com|unsplash\.com|openverse\.org)$/i;
    const wordCount = (sections) => sections.flatMap((section) => section.paragraphes || []).join(" ").split(/\s+/).filter(Boolean).length;
    function publicationChecks(input) {
        const checks = [];
        const add = (level, text) => checks.push({ level, text });
        const title = (input.title || "").trim();
        if (!title) add("error", "Titre manquant.");
        else if (title.length > 110) add("warn", `Titre très long (${title.length} caractères) : coupé sur Google et dans les partages. Idéal : moins de 70.`);
        else if (title.length > 70) add("warn", `Titre un peu long pour Google (${title.length} caractères, moins de 70 conseillé).`);
        else add("ok", `Titre de bonne longueur (${title.length} caractères).`);

        const deck = (input.deck || "").trim();
        if (!deck) add("error", "Chapô manquant.");
        else if (deck.length < 60) add("warn", "Chapô très court : deux phrases qui donnent envie de lire.");
        else if (deck.length > 320) add("warn", `Chapô long (${deck.length} caractères) : il sera coupé dans les cartes.`);
        else add("ok", "Chapô de bonne longueur.");

        if (!input.categoryKey || !mediaData[input.categoryKey]) add("error", "Rubrique non choisie.");

        const image = (input.image || "").trim();
        let host = "";
        try { host = new URL(image).hostname; } catch { /* adresse vide ou invalide */ }
        const ownStorage = /(^|\.)supabase\.co$/i.test(host) && image.includes("/storage/v1/object/public/");
        if (!host) add("error", "Photo manquante.");
        else if (!ownStorage && !FREE_PHOTO_HOSTS.test(host)) add("warn", "Photo d’un autre site : elle n’est sans doute pas libre de droits. Utilise « Chercher une photo libre de droits » ou envoie ta propre photo.");
        else add("ok", ownStorage ? "Photo envoyée par la rédaction." : "Photo libre de droits.");
        if (host && !(input.credit || "").trim() && !ownStorage) add("warn", "Crédit photo manquant.");
        if (host && !(input.alt || "").trim()) add("error", "Légende de la photo manquante.");

        const sections = input.sections || [];
        if (input.sectionsError) add("error", input.sectionsError);
        else {
            const words = wordCount(sections);
            const headings = sections.filter((section) => !section.encadre && (section.titre || "").trim()).length;
            if (words < 120) add("warn", `Article très court (${words} mots).`);
            else add("ok", `${words} mots · environ ${Math.max(1, Math.round(words / 220))} min de lecture.`);
            if (words > 600 && !headings) add("warn", "Long article sans intertitre : ajoute des « ## » pour l’aérer.");
            const text = sections.flatMap((section) => section.paragraphes || []).join("\n");
            if (/[^\n]\s\*\s+[A-ZÀ-Ý0-9]/.test(text) && !/^\s*\*\s/m.test(text)) add("warn", "Liste à puces sur une seule ligne : mets chaque élément sur sa propre ligne, commençant par « * ».");
            if (/\]\(http:\/\//.test(text)) add("warn", "Un lien commence par http:// : préfère https:// si le site le permet.");
        }
        return checks;
    }
    const editorChecksInput = () => {
        let sections = [];
        let sectionsError = "";
        try { sections = parseSections(fields.content.value).concat(readBoxes()); } catch (error) { sectionsError = error.message; }
        return { title: fields.title.value, deck: fields.deck.value, categoryKey: categorySelect.value, image: fields.image.value, alt: fields.alt.value, credit: fields.credit.value, sections, sectionsError };
    };
    const checkList = document.getElementById("publish-check-list");
    function renderChecks() {
        if (!checkList) return;
        const icons = { ok: "✓", warn: "!", error: "✕" };
        checkList.replaceChildren(...publicationChecks(editorChecksInput()).map((check) => {
            const item = document.createElement("li");
            item.className = `publish-check is-${check.level}`;
            const icon = document.createElement("span");
            icon.className = "publish-check-icon";
            icon.setAttribute("aria-hidden", "true");
            icon.textContent = icons[check.level];
            const label = document.createElement("span");
            label.textContent = check.text;
            item.append(icon, label);
            return item;
        }));
    }
    let checksTimer = 0;
    function scheduleChecks() {
        window.clearTimeout(checksTimer);
        checksTimer = window.setTimeout(renderChecks, 350);
    }
    // Avant de mettre en ligne : les points à revoir sont rappelés (on peut publier quand même).
    function confirmPublication(checks, title) {
        const issues = checks.filter((check) => check.level !== "ok");
        if (!issues.length) return true;
        const blocking = issues.filter((check) => check.level === "error");
        const lines = issues.map((check) => `${check.level === "error" ? "✕" : "•"} ${check.text}`).join("\n");
        if (blocking.length) {
            window.alert(`« ${title} » ne peut pas encore être publié :\n\n${lines}`);
            return false;
        }
        return window.confirm(`Avant de publier « ${title} » :\n\n${lines}\n\nPublier quand même ?`);
    }

    let saving = false;
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        // Un seul enregistrement à la fois (ex. Ctrl+S tapé deux fois pendant l'envoi).
        if (saving) return;
        const categoryKey = categorySelect.value;
        const category = mediaData[categoryKey];
        if (!category) {
            setStatus("Choisis une rubrique valide.", "error");
            categorySelect.focus();
            return;
        }

        let imageUrl;
        try {
            imageUrl = new URL(fields.image.value.trim());
        } catch {
            setStatus("Saisis une adresse d’image valide en HTTPS.", "error");
            fields.image.focus();
            return;
        }
        if (imageUrl.protocol !== "https:") {
            setStatus("L’image doit être hébergée sur une adresse HTTPS.", "error");
            fields.image.focus();
            return;
        }

        let sections;
        try {
            // Texte de l'article, puis encadrés (affichés en bas de l'article).
            sections = parseSections(fields.content.value).concat(readBoxes());
        } catch (error) {
            setStatus(error.message, "error");
            fields.content.focus();
            return;
        }

        const existing = editingSlug ? homeArticles.find((article) => article.slug === editingSlug) : null;
        if (editingSlug && !existing) {
            setStatus("Cet article n’existe plus. Actualise la page avant de continuer.", "error");
            return;
        }

        const article = {
            slug: existing ? existing.slug : createUniqueSlug(fields.title.value.trim(), homeArticles),
            categoryKey,
            type: fields.type.value.trim(),
            title: fields.title.value.trim(),
            deck: fields.deck.value.trim(),
            image: imageUrl.href,
            alt: fields.alt.value.trim(),
            credit: fields.credit.value.trim(),
            author: fields.author ? fields.author.value.trim() : undefined,
            headline: fields.headline?.checked === true,
            ...(scheduleCard && !scheduleCard.hidden
                ? { scheduledAt: fields.schedule.value ? new Date(fields.schedule.value).toISOString() : "" }
                : {}),
            sections
        };
        if (article.scheduledAt && Date.parse(article.scheduledAt) < Date.now() + 60000) {
            setStatus("Choisis une heure de sortie dans le futur (au moins dans quelques minutes).", "error");
            fields.schedule.focus();
            return;
        }
        // Nouvel article (mis en ligne dès sa création, sauf s'il est programmé) : rappel des points à revoir.
        if (!existing && !article.scheduledAt && !confirmPublication(publicationChecks(article), article.title)) return;
        saveButton.disabled = true;
        saving = true;
        try {
            // Article existant : on indique la version de départ. Si quelqu'un a enregistré entre-temps
            // (409), on fusionne ses changements avec les nôtres et on réessaie, sans rien écraser.
            let payload = existing ? { ...article, baseUpdatedAt: editingBase?.updatedAt || undefined } : article;
            let mergedWithOthers = false;
            let saved;
            for (let attempt = 0; ; attempt += 1) {
                try {
                    saved = await requestJson(
                        existing
                            ? `/api/admin/articles/${encodeURIComponent(existing.slug)}`
                            : "/api/admin/articles",
                        {
                            method: existing ? "PATCH" : "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify(payload)
                        }
                    );
                    break;
                } catch (error) {
                    // Nouvel article : quelqu'un vient de créer un article au même identifiant (même titre).
                    // On recharge la liste et on prend un identifiant libre, sans rien perdre.
                    if (!existing && error.status === 409 && attempt < 3) {
                        try { await reloadAdminArticles(); } catch { /* on essaie avec la liste connue */ }
                        let slug = createUniqueSlug(payload.title, homeArticles);
                        if (slug === payload.slug) slug = `${payload.slug}-${Math.random().toString(36).slice(2, 6)}`;
                        payload = { ...payload, slug };
                        continue;
                    }
                    const latest = error.body?.latest;
                    if (error.status !== 409 || !latest || !editingBase || attempt >= 3) throw error;
                    const merged = mergeWithLatest(editingBase, payload, latest);
                    if (!merged) {
                        throw new Error("Quelqu’un a modifié les mêmes passages que toi pendant que tu éditais. "
                            + "Pour ne rien écraser, rien n’a été enregistré : copie tes changements, "
                            + "rouvre l’article (dernière version), puis recolle-les.");
                    }
                    editingBase = baseSnapshot(latest);
                    payload = { ...merged, baseUpdatedAt: latest.updatedAt || undefined };
                    mergedWithOthers = true;
                }
            }
            if (existing) {
                replaceArticle(saved);
            } else {
                homeArticles.unshift(saved);
            }
            setStatus(saved.scheduledAt ? `Article programmé : il sortira ${scheduleLabel.format(new Date(saved.scheduledAt))}.`
                : !existing ? "Article créé et publié."
                : saved.isPublished === false ? "Brouillon enregistré. Clique sur « Publier » pour le mettre en ligne."
                : mergedWithOthers ? "Article modifié. Les changements faits entre-temps par un autre admin ont été conservés."
                : "Article modifié.");
            clearDraft(existing ? existing.slug : null);
            resetEditor();
            showView("articles");
            renderArticles();
        } catch (error) {
            setStatus(error.message, "error");
            // Un échec d'enregistrement ne doit jamais passer inaperçu (la bulle disparaît toute seule).
            window.alert(`⚠️ L’article n’a PAS été enregistré.\n\n${error.message}\n\nTon texte est toujours dans l’éditeur.`);
        } finally {
            saveButton.disabled = false;
            saving = false;
        }
    });

    cancelButton.addEventListener("click", () => {
        if (!leaveEditorAllowed()) return;
        resetEditor();
        showView("articles");
    });
    filter.addEventListener("input", renderArticles);

    // Le fichier part dès qu'il est choisi ; « Envoyer » permet de réessayer après une erreur.
    imageFile.addEventListener("change", () => {
        const file = imageFile.files[0];
        uploadButton.disabled = !file;
        imageFileName.textContent = file ? file.name : "JPG, PNG, WebP ou AVIF · allégée automatiquement";
        if (file) uploadImage();
    });
    uploadButton.addEventListener("click", uploadImage);

    async function uploadImage() {
        const file = imageFile.files[0];
        if (!file) {
            setStatus("Choisis d’abord une image à envoyer.", "error");
            imageFile.focus();
            return;
        }
        uploadButton.disabled = true;
        setStatus("Optimisation de l’image…");
        try {
            // Photo allégée avant l'envoi (2000 px maximum, WebP) : pages plus rapides.
            const light = await compressImage(file);
            setStatus("Envoi de l’image…");
            const formData = new FormData();
            formData.append("file", light);
            const result = await requestJson("/api/admin/images", { method: "POST", body: formData });
            fields.image.value = result.url;
            editorDirty = true;
            updateImagePreview();
            imageFileName.textContent = light === file
                ? `${file.name} · envoyée`
                : `${file.name} · envoyée, allégée de ${formatSize(file.size)} à ${formatSize(light.size)}`;
            setStatus("Image envoyée et ajoutée à l’article.");
        } catch (error) {
            setStatus(error.message, "error");
        } finally {
            uploadButton.disabled = false;
        }
    }

    // ── Génération automatique : flux d'actualité et génération à la demande ──
    const sourceForm = document.getElementById("source-form");
    const sourceList = document.getElementById("source-list");
    const sourceName = document.getElementById("source-name-input");
    const sourceUrl = document.getElementById("source-url-input");
    const sourceCategory = document.getElementById("source-category-input");
    const addSourceButton = document.getElementById("add-source");
    const generateButton = document.getElementById("generate-now");
    const generateStatus = document.getElementById("generate-status");
    let sources = [];

    const relativeDate = new Intl.DateTimeFormat("fr-FR", {
        day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris"
    });

    function renderSources() {
        sourceList.replaceChildren();
        if (!sources.length) {
            const empty = document.createElement("p");
            empty.className = "admin-empty";
            empty.textContent = "Aucun flux pour le moment. Ajoute un flux RSS ci-dessous pour lancer la génération automatique.";
            sourceList.append(empty);
            return;
        }
        sources.forEach((source) => {
            const item = document.createElement("article");
            item.className = "admin-source";
            item.classList.toggle("is-paused", !source.is_active);
            const copy = document.createElement("div");
            copy.className = "admin-article-copy";
            const meta = document.createElement("span");
            meta.className = "admin-article-category";
            meta.textContent = `${mediaData[source.category_key]?.titre || source.category_key}${source.is_active ? "" : " · en pause"}`;
            const name = document.createElement("h3");
            name.textContent = source.name;
            const url = document.createElement("p");
            url.className = "admin-source-url";
            url.textContent = source.feed_url;
            copy.append(meta, name, url);
            const state = document.createElement("p");
            state.className = "admin-source-state";
            if (source.last_error) {
                state.classList.add("is-error");
                state.textContent = `Dernière lecture en erreur : ${source.last_error}`;
            } else if (source.last_checked_at) {
                state.textContent = `Lu le ${relativeDate.format(new Date(source.last_checked_at))}`;
            } else {
                // Le flux a été vérifié à l'ajout ; il sera utilisé en priorité à la prochaine génération.
                state.classList.add("is-pending");
                state.textContent = `Flux vérifié${source.created_at ? ` le ${relativeDate.format(new Date(source.created_at))}` : ""} · utilisé en priorité à la prochaine génération (toutes les heures, ou bouton « Générer maintenant »).`;
            }
            copy.append(state);

            const actions = document.createElement("div");
            actions.className = "admin-article-actions";
            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.textContent = source.is_active ? "Mettre en pause" : "Réactiver";
            toggle.addEventListener("click", () => toggleSource(source, toggle));
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "delete-article";
            remove.textContent = "Supprimer";
            remove.addEventListener("click", () => removeSource(source));
            actions.append(toggle, remove);
            item.append(copy, actions);
            sourceList.append(item);
        });
    }

    async function loadSources() {
        try {
            sources = await requestJson("/api/admin/sources", { cache: "no-store" });
            renderSources();
        } catch (error) {
            sourceList.replaceChildren(Object.assign(document.createElement("p"), {
                className: "admin-empty", textContent: error.message
            }));
        }
    }

    async function toggleSource(source, button) {
        button.disabled = true;
        try {
            const updated = await requestJson(`/api/admin/sources/${encodeURIComponent(source.id)}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ isActive: !source.is_active })
            });
            source.is_active = updated.is_active;
            renderSources();
        } catch (error) {
            generateStatus.textContent = error.message;
            button.disabled = false;
        }
    }

    async function removeSource(source) {
        if (!window.confirm(`Ne plus suivre « ${source.name} » ? Les articles déjà générés sont conservés.`)) return;
        try {
            await requestJson(`/api/admin/sources/${encodeURIComponent(source.id)}`, { method: "DELETE" });
            sources = sources.filter((item) => item.id !== source.id);
            renderSources();
            generateStatus.textContent = "Flux supprimé.";
        } catch (error) {
            generateStatus.textContent = error.message;
        }
    }

    sourceForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        addSourceButton.disabled = true;
        generateStatus.textContent = "Vérification du flux…";
        try {
            const created = await requestJson("/api/admin/sources", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: sourceName.value.trim(),
                    feedUrl: sourceUrl.value.trim(),
                    categoryKey: sourceCategory.value
                })
            });
            sources.push(created);
            renderSources();
            sourceForm.reset();
            generateStatus.textContent = `Flux ajouté : ${created.itemCount} actualité(s) trouvée(s).`;
        } catch (error) {
            generateStatus.textContent = error.message;
        } finally {
            addSourceButton.disabled = false;
        }
    });

    const generateCount = document.getElementById("generate-count");
    let generatePoll = 0;

    async function reloadAdminArticles() {
        const articles = await requestJson("/api/admin/articles", { cache: "no-store" });
        homeArticles.splice(0, homeArticles.length, ...articles);
        renderArticles();
        return articles;
    }

    // Plusieurs articles : ils sont rédigés un par un en arrière-plan ; on rafraîchit la liste
    // régulièrement pour les montrer dès qu'ils arrivent.
    function followBatch(count, knownSlugs) {
        window.clearInterval(generatePoll);
        const startedAt = Date.now();
        const maxWait = count * 60000 + 60000;
        let arrived = [];
        const tick = async () => {
            try {
                const articles = await reloadAdminArticles();
                arrived = articles.filter((article) => !knownSlugs.has(article.slug));
            } catch { /* nouvel essai au prochain passage */ }
            const done = arrived.length >= count || Date.now() - startedAt > maxWait;
            generateStatus.textContent = done
                ? (arrived.length
                    ? `${arrived.length} nouveau${arrived.length > 1 ? "x" : ""} brouillon${arrived.length > 1 ? "s" : ""} prêt${arrived.length > 1 ? "s" : ""} dans Articles.${arrived.length < count ? " Les flux n’avaient pas plus d’actualités exploitables pour le moment." : ""}`
                    : "Aucun nouveau brouillon : les flux n’ont pas d’actualité exploitable pour le moment (doublons, articles payants ou trop anciens).")
                : `Rédaction en cours… ${arrived.length}/${count} brouillon${count > 1 ? "s" : ""} arrivé${arrived.length > 1 ? "s" : ""}.`;
            if (done) {
                window.clearInterval(generatePoll);
                generateButton.disabled = false;
                generateCount.disabled = false;
                await loadSources().catch(() => {});
            }
        };
        generatePoll = window.setInterval(tick, 12000);
    }

    generateButton.addEventListener("click", async () => {
        const count = Number(generateCount?.value || 1);
        generateButton.disabled = true;
        if (generateCount) generateCount.disabled = true;
        generateStatus.textContent = count === 1
            ? "Lecture des flux et rédaction en cours… (jusqu’à une minute)"
            : `Lancement de la rédaction de ${count} articles…`;
        let batchStarted = false;
        try {
            const knownSlugs = new Set(homeArticles.map((article) => article.slug));
            const report = await requestJson("/api/admin/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ count })
            });
            if (report.queued) {
                batchStarted = true;
                generateStatus.textContent = `Rédaction en cours… 0/${report.queued} brouillon arrivé. ${report.message}`;
                followBatch(report.queued, knownSlugs);
                return;
            }
            const problems = report.failed?.length
                ? ` ${report.failed.length} problème(s) : ${report.failed.map((item) => item.error).slice(0, 2).join(" · ")}`
                : "";
            generateStatus.textContent = `${report.message}${problems}`;
            if (report.generated?.length) {
                await reloadAdminArticles();
                setStatus(`Nouveau brouillon : « ${report.generated[0].title} ». Relis-le puis publie-le.`);
            }
            await loadSources();
        } catch (error) {
            generateStatus.textContent = error.message;
        } finally {
            if (!batchStarted) {
                generateButton.disabled = false;
                if (generateCount) generateCount.disabled = false;
            }
        }
    });

    // ── Podcasts et vidéos ──
    const mediaForm = document.getElementById("media-form");
    const mediaList = document.getElementById("media-list");
    const mediaStatus = document.getElementById("media-status");
    const mediaKind = document.getElementById("media-kind-input");
    const mediaTitle = document.getElementById("media-title-input");
    const mediaDescription = document.getElementById("media-description-input");
    const mediaDuration = document.getElementById("media-duration-input");
    const mediaAudioFile = document.getElementById("media-audio-file");
    const mediaAudioUrl = document.getElementById("media-audio-url");
    const mediaVideoUrl = document.getElementById("media-video-url");
    const mediaProgress = document.getElementById("media-progress");
    const addMediaButton = document.getElementById("add-media");
    let mediaItems = [];

    function syncMediaKind() {
        mediaForm.querySelectorAll("[data-media-kind]").forEach((field) => {
            field.hidden = field.dataset.mediaKind !== mediaKind.value;
        });
    }
    mediaKind.addEventListener("change", syncMediaKind);
    syncMediaKind();

    function renderMedia() {
        mediaList.replaceChildren();
        if (!mediaItems.length) {
            mediaList.append(Object.assign(document.createElement("p"), {
                className: "admin-empty", textContent: "Aucun podcast ni vidéo pour le moment."
            }));
            return;
        }
        mediaItems.forEach((item) => {
            const row = document.createElement("article");
            row.className = "admin-source";
            row.classList.toggle("is-paused", !item.isPublished);
            const copy = document.createElement("div");
            copy.className = "admin-article-copy";
            const meta = document.createElement("span");
            meta.className = "admin-article-category";
            meta.textContent = `${item.kind === "podcast" ? "Podcast" : "Vidéo"}${item.durationLabel ? ` · ${item.durationLabel}` : ""}${item.isPublished ? "" : " · masqué"}`;
            const title = document.createElement("h3");
            title.textContent = item.title;
            const link = document.createElement("a");
            link.className = "admin-article-source";
            link.href = item.kind === "podcast" ? item.audioUrl : item.videoUrl;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = item.kind === "podcast" ? "Écouter le fichier" : "Voir la vidéo";
            copy.append(meta, title, link);
            const actions = document.createElement("div");
            actions.className = "admin-article-actions";
            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.className = item.isPublished ? "unpublish-article" : "publish-article";
            toggle.textContent = item.isPublished ? "Masquer" : "Publier";
            toggle.addEventListener("click", async () => {
                toggle.disabled = true;
                try {
                    const updated = await requestJson(`/api/admin/media/${encodeURIComponent(item.id)}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ isPublished: !item.isPublished })
                    });
                    Object.assign(item, updated);
                    renderMedia();
                } catch (error) {
                    mediaStatus.textContent = error.message;
                    toggle.disabled = false;
                }
            });
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "delete-article";
            remove.textContent = "Supprimer";
            remove.addEventListener("click", async () => {
                if (!window.confirm(`Supprimer « ${item.title} » ?${item.kind === "podcast" ? " Le fichier audio hébergé sera aussi supprimé." : ""}`)) return;
                try {
                    await requestJson(`/api/admin/media/${encodeURIComponent(item.id)}`, { method: "DELETE" });
                    mediaItems = mediaItems.filter((other) => other.id !== item.id);
                    renderMedia();
                    mediaStatus.textContent = "Média supprimé.";
                } catch (error) {
                    mediaStatus.textContent = error.message;
                }
            });
            // Titre, description et durée modifiables après publication.
            const edit = document.createElement("button");
            edit.type = "button";
            edit.textContent = "Modifier";
            edit.addEventListener("click", () => {
                if (row.querySelector(".admin-media-edit")) return;
                const editor = document.createElement("form");
                editor.className = "admin-media-edit";
                editor.innerHTML = `
                    <label><span>Titre</span><input name="title" type="text" maxlength="160" required></label>
                    <label><span>Description <span class="admin-optional">(facultatif)</span></span><textarea name="description" rows="2" maxlength="600"></textarea></label>
                    <label><span>Durée <span class="admin-optional">(facultatif)</span></span><input name="durationLabel" type="text" maxlength="20" placeholder="Ex. 3 min"></label>
                    <div class="admin-form-actions">
                        <button class="admin-button" type="submit">Enregistrer</button>
                        <button class="admin-button is-secondary" type="button" data-cancel>Annuler</button>
                    </div>`;
                editor.elements.title.value = item.title || "";
                editor.elements.description.value = item.description || "";
                editor.elements.durationLabel.value = item.durationLabel || "";
                editor.querySelector("[data-cancel]").addEventListener("click", () => editor.remove());
                editor.addEventListener("submit", async (event) => {
                    event.preventDefault();
                    const save = editor.querySelector("button[type='submit']");
                    save.disabled = true;
                    try {
                        Object.assign(item, await requestJson(`/api/admin/media/${encodeURIComponent(item.id)}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                title: editor.elements.title.value.trim(),
                                description: editor.elements.description.value.trim(),
                                durationLabel: editor.elements.durationLabel.value.trim()
                            })
                        }));
                        renderMedia();
                        mediaStatus.textContent = `« ${item.title} » est modifié.`;
                    } catch (error) {
                        mediaStatus.textContent = error.message;
                        save.disabled = false;
                    }
                });
                row.append(editor);
                editor.elements.title.focus();
            });
            actions.append(edit, toggle);
            // Vidéo : la vignette affichée sur le site peut être remplacée à tout moment.
            if (item.kind === "video") {
                const thumbInput = Object.assign(document.createElement("input"), {
                    type: "file", accept: "image/jpeg,image/png,image/webp,image/avif", hidden: true
                });
                const thumbButton = document.createElement("button");
                thumbButton.type = "button";
                thumbButton.textContent = "Changer la vignette";
                thumbButton.addEventListener("click", () => thumbInput.click());
                thumbInput.addEventListener("change", async () => {
                    const image = thumbInput.files[0];
                    if (!image) return;
                    thumbButton.disabled = true;
                    mediaStatus.textContent = "Envoi de la vignette…";
                    try {
                        const imageUrl = await uploadImageFile(image);
                        Object.assign(item, await requestJson(`/api/admin/media/${encodeURIComponent(item.id)}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ imageUrl })
                        }));
                        renderMedia();
                        mediaStatus.textContent = `Nouvelle vignette enregistrée pour « ${item.title} ».`;
                    } catch (error) {
                        mediaStatus.textContent = error.message;
                        thumbButton.disabled = false;
                    }
                });
                actions.append(thumbButton, thumbInput);
                if (item.thumbnail) {
                    const thumb = document.createElement("img");
                    thumb.className = "admin-media-thumb";
                    thumb.src = item.thumbnail;
                    thumb.alt = "";
                    thumb.loading = "lazy";
                    row.classList.add("has-thumb");
                    row.append(thumb);
                }
            }
            actions.append(remove);
            row.append(copy, actions);
            mediaList.append(row);
        });
    }

    async function loadMedia() {
        try {
            mediaItems = await requestJson("/api/admin/media", { cache: "no-store" });
            renderMedia();
        } catch (error) {
            mediaList.replaceChildren(Object.assign(document.createElement("p"), { className: "admin-empty", textContent: error.message }));
        }
    }

    // ── Glisser-déposer des fichiers audio et vidéo ──
    const mediaVideoFile = document.getElementById("media-video-file");
    const mediaVideoPreview = document.getElementById("media-video-preview");
    const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
    // Vidéo déposée : jusqu'à 2 Go ; au-delà de 50 Mo (ou au format iPhone .mov), elle est
    // recompressée dans le navigateur en MP4 H.264 720p pour tenir dans le stockage gratuit.
    const MAX_VIDEO_INPUT_BYTES = 2 * 1024 * 1024 * 1024;
    const COMPRESSED_TARGET_BYTES = 45 * 1024 * 1024;
    const mediaThumbFile = document.getElementById("media-thumb-file");

    function needsCompression(file) {
        return file.size > MAX_MEDIA_BYTES || file.type === "video/quicktime";
    }

    async function compressVideo(file, onProgress) {
        if (!("VideoEncoder" in window)) {
            throw new Error("Ce navigateur ne sait pas compresser les vidéos. Utilise Chrome, Edge ou Safari récent, ou mets la vidéo sur YouTube.");
        }
        const mb = await import("/legacy/vendor/mediabunny-1.64.0.min.mjs");
        const input = new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BlobSource(file) });
        const track = await input.getPrimaryVideoTrack();
        if (!track) throw new Error("Aucune image vidéo trouvée dans ce fichier.");
        const duration = await input.computeDuration();

        // 720p : le plus petit côté passe à 720 px (vidéo verticale ou horizontale), dimensions paires.
        const scale = Math.min(1, 720 / Math.min(track.displayWidth, track.displayHeight));
        const width = Math.max(2, Math.round((track.displayWidth * scale) / 2) * 2);
        const height = Math.max(2, Math.round((track.displayHeight * scale) / 2) * 2);

        // Débit calculé pour rester sous 45 Mo, plafonné à 2,5 Mb/s (bonne qualité en 720p).
        const audioBitrate = 96000;
        const videoBitrate = Math.min(2500000, Math.floor((COMPRESSED_TARGET_BYTES * 8) / Math.max(duration, 1) - audioBitrate));
        if (videoBitrate < 350000) {
            throw new Error(`Vidéo trop longue (${Math.round(duration / 60)} min) pour tenir en 50 Mo avec une qualité correcte. Mets-la sur YouTube (non répertoriée) et colle le lien.`);
        }
        const encodable = await mb.canEncodeVideo("avc", { width, height, bitrate: videoBitrate });
        if (!encodable) throw new Error("Ce navigateur ne sait pas encoder en H.264. Utilise Chrome, Edge ou Safari récent.");

        const output = new mb.Output({
            format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }),
            target: new mb.BufferTarget()
        });
        const conversion = await mb.Conversion.init({
            input,
            output,
            video: { width, height, fit: "contain", codec: "avc", quality: new mb.Quality({ bitrate: videoBitrate, bitrateMode: "constant" }) },
            audio: { codec: "aac", quality: new mb.Quality({ bitrate: audioBitrate }) }
        });
        if (!conversion.isValid) {
            const reasons = conversion.discardedTracks.map((item) => item.reason).join(", ");
            throw new Error(`Cette vidéo ne peut pas être compressée ici (${reasons || "format non pris en charge"}).`);
        }
        conversion.onProgress = (progress) => onProgress(Math.min(1, progress));
        await conversion.execute();
        const buffer = output.target.buffer;
        if (!buffer || !buffer.byteLength) throw new Error("La compression n’a produit aucun fichier.");
        const name = file.name.replace(/\.[^.]+$/, "") + ".mp4";
        return new File([buffer], name, { type: "video/mp4" });
    }

    // Envoi d'une image (vignette) par la même route que les photos d'articles.
    // Allège une photo dans le navigateur : 2000 px maximum sur le grand côté, WebP qualité 82
    // (JPEG si le navigateur ne sait pas produire de WebP). Une image déjà légère reste telle quelle.
    async function compressImage(file, { maxSide = 2000, quality = 0.82 } = {}) {
        if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) {
            throw new Error("Choisis une image JPG, PNG, WebP ou AVIF.");
        }
        if (file.size > 30 * 1024 * 1024) throw new Error("Cette image est trop lourde (30 Mo maximum).");
        let bitmap;
        try {
            bitmap = await createImageBitmap(file);
        } catch {
            throw new Error("Cette image n’a pas pu être lue. Essaie un autre fichier.");
        }
        const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
        if (scale === 1 && file.size <= 450 * 1024) {
            bitmap.close?.();
            return file;
        }
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        const context = canvas.getContext("2d");
        context.fillStyle = "#ffffff";   // fond blanc pour les PNG transparents passés en JPEG
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close?.();
        const toBlob = (type) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));
        let blob = await toBlob("image/webp");
        if (!blob || blob.type !== "image/webp") blob = await toBlob("image/jpeg");
        if (!blob) return file;
        // On garde l'original s'il est déjà plus léger que la version recompressée.
        if (blob.size >= file.size && scale === 1) return file;
        if (blob.size > 4 * 1024 * 1024) throw new Error("Même allégée, l’image dépasse 4 Mo. Essaie une photo plus petite.");
        const extension = blob.type === "image/webp" ? "webp" : "jpg";
        return new File([blob], file.name.replace(/\.[^.]+$/, "") + "." + extension, { type: blob.type });
    }

    async function uploadImageFile(original) {
        if (!/^image\/(jpeg|png|webp|avif)$/.test(original.type)) throw new Error("La vignette doit être une image JPG, PNG, WebP ou AVIF.");
        const file = await compressImage(original, { maxSide: 1600 });
        const form = new FormData();
        form.append("file", file);
        const result = await requestJson("/api/admin/images", { method: "POST", body: form });
        return result.url;
    }

    const FILE_KINDS = {
        podcast: { input: mediaAudioFile, test: (file) => /^audio\//.test(file.type) },
        video: { input: mediaVideoFile, test: (file) => /^video\/(mp4|webm|quicktime)$/.test(file.type) }
    };

    function formatSize(bytes) {
        return bytes >= 1048576
            ? `${(bytes / 1048576).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`
            : `${Math.max(1, Math.round(bytes / 1024))} Ko`;
    }

    function formatDuration(seconds) {
        if (!Number.isFinite(seconds) || seconds <= 0) return "";
        if (seconds < 60) return `${Math.round(seconds)} s`;
        const minutes = Math.round(seconds / 60);
        return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}` : `${minutes} min`;
    }

    function titleFromFile(name) {
        return name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
    }

    function resetDropzones() {
        mediaForm.querySelectorAll("[data-dropzone]").forEach((zone) => {
            zone.classList.remove("has-file", "is-too-big", "is-dragging");
            const label = zone.querySelector("[data-file-label]");
            label.hidden = true;
            label.textContent = "";
        });
        if (mediaVideoPreview.dataset.url) URL.revokeObjectURL(mediaVideoPreview.dataset.url);
        delete mediaVideoPreview.dataset.url;
        mediaVideoPreview.removeAttribute("src");
        mediaVideoPreview.hidden = true;
    }

    // Lit le nom, le poids et la durée du fichier, sans l'envoyer ; prépare l'aperçu vidéo.
    function inspectFile(kind, file) {
        const zone = FILE_KINDS[kind].input.closest("[data-dropzone]");
        const label = zone.querySelector("[data-file-label]");
        // Vidéo lourde : compressée avant l'envoi. Audio : 50 Mo maximum.
        const tooBig = kind === "video" ? file.size > MAX_VIDEO_INPUT_BYTES : file.size > MAX_MEDIA_BYTES;
        const willCompress = kind === "video" && !tooBig && needsCompression(file);
        label.hidden = false;
        label.textContent = `${file.name} · ${formatSize(file.size)}${tooBig
            ? (kind === "video" ? " — trop lourd (2 Go maximum)" : " — trop lourd (50 Mo maximum)")
            : willCompress ? " — sera compressée automatiquement avant l’envoi" : ""}`;
        zone.classList.add("has-file");
        zone.classList.toggle("is-too-big", tooBig);
        zone.classList.toggle("will-compress", willCompress);
        if (!mediaTitle.value.trim()) mediaTitle.value = titleFromFile(file.name);

        const url = URL.createObjectURL(file);
        const probe = kind === "video" ? mediaVideoPreview : new Audio();
        probe.preload = "metadata";
        probe.onloadedmetadata = () => {
            const duration = formatDuration(probe.duration);
            if (duration && !mediaDuration.value.trim()) mediaDuration.value = duration;
            if (kind === "video") {
                probe.hidden = false;
                try { probe.currentTime = Math.min(1, probe.duration / 2); } catch { /* aperçu sur la première image */ }
            } else {
                URL.revokeObjectURL(url);
            }
        };
        probe.onerror = () => {
            if (kind !== "video") URL.revokeObjectURL(url);
        };
        if (kind === "video") {
            if (mediaVideoPreview.dataset.url) URL.revokeObjectURL(mediaVideoPreview.dataset.url);
            mediaVideoPreview.dataset.url = url;
        }
        probe.src = url;
    }

    // Un fichier lâché sur une zone : audio → épisode de podcast, vidéo → vidéo (le type suit le fichier).
    function acceptFile(file) {
        const kind = FILE_KINDS.video.test(file) ? "video" : FILE_KINDS.podcast.test(file) ? "podcast" : null;
        if (!kind) {
            mediaStatus.textContent = "Ce fichier n’est ni un fichier audio (MP3, M4A, AAC, OGG, WAV) ni une vidéo (MP4, WebM, MOV).";
            return;
        }
        if (mediaKind.value !== kind) {
            mediaKind.value = kind;
            syncMediaKind();
        }
        const transfer = new DataTransfer();
        transfer.items.add(file);
        FILE_KINDS[kind].input.files = transfer.files;
        mediaStatus.textContent = "";
        inspectFile(kind, file);
    }

    mediaForm.querySelectorAll("[data-dropzone]").forEach((zone) => {
        const input = zone.querySelector("input[type='file']");
        const kind = input === mediaVideoFile ? "video" : "podcast";
        input.addEventListener("change", () => {
            if (input.files[0]) inspectFile(kind, input.files[0]);
        });
        ["dragenter", "dragover"].forEach((type) => zone.addEventListener(type, (event) => {
            event.preventDefault();
            zone.classList.add("is-dragging");
        }));
        ["dragleave", "dragend"].forEach((type) => zone.addEventListener(type, (event) => {
            if (!zone.contains(event.relatedTarget)) zone.classList.remove("is-dragging");
        }));
        zone.addEventListener("drop", (event) => {
            event.preventDefault();
            zone.classList.remove("is-dragging");
            const file = event.dataTransfer?.files?.[0];
            if (file) acceptFile(file);
        });
    });

    // Un fichier lâché à côté d'une zone ne doit pas ouvrir la vidéo à la place de l'administration.
    window.addEventListener("dragover", (event) => event.preventDefault());
    window.addEventListener("drop", (event) => event.preventDefault());

    // Couverture d'une vidéo : une image prise dans la vidéo, envoyée comme une photo d'article.
    async function captureCover() {
        const video = mediaVideoPreview;
        if (!video.src || !video.videoWidth) return "";
        if (video.seeking || video.readyState < 2) {
            await new Promise((resolve) => {
                video.addEventListener("seeked", resolve, { once: true });
                window.setTimeout(resolve, 1500);
            });
        }
        const scale = Math.min(1, 1280 / video.videoWidth);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
        if (!blob) return "";
        const form = new FormData();
        form.append("file", new File([blob], "couverture.jpg", { type: "image/jpeg" }));
        const result = await requestJson("/api/admin/images", { method: "POST", body: form });
        return result.url || "";
    }

    // Envoi direct du fichier (audio ou vidéo) vers Supabase Storage, avec progression.
    function uploadFile(file, kind) {
        return requestJson("/api/admin/media/upload-url", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ kind, contentType: file.type, size: file.size })
        }).then(({ uploadUrl, publicUrl }) => new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open("PUT", uploadUrl);
            xhr.setRequestHeader("Content-Type", file.type);
            xhr.upload.addEventListener("progress", (event) => {
                if (!event.lengthComputable) return;
                const percent = Math.round((event.loaded / event.total) * 100);
                mediaProgress.value = percent;
                mediaStatus.textContent = `${kind === "video" ? "Envoi de la vidéo" : "Envoi du fichier audio"}… ${percent} %`;
            });
            xhr.addEventListener("load", () => (xhr.status >= 200 && xhr.status < 300
                ? resolve(publicUrl)
                : reject(new Error(`Envoi du fichier refusé par le stockage (${xhr.status}).`))));
            xhr.addEventListener("error", () => reject(new Error("Envoi du fichier interrompu. Vérifie ta connexion.")));
            xhr.send(file);
        }));
    }

    mediaForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const kind = mediaKind.value;
        const file = FILE_KINDS[kind].input.files[0] || null;
        if (kind === "podcast" && !file && !mediaAudioUrl.value.trim()) {
            mediaStatus.textContent = "Dépose un fichier audio ou colle un lien vers le fichier.";
            return;
        }
        if (kind === "video" && !file && !mediaVideoUrl.value.trim()) {
            mediaStatus.textContent = "Dépose ta vidéo ou colle un lien YouTube ou Vimeo.";
            return;
        }
        if (file && file.size === 0) {
            mediaStatus.textContent = "Ce fichier est vide. Exporte-le de nouveau puis dépose-le.";
            return;
        }
        if (file && kind === "podcast" && file.size > MAX_MEDIA_BYTES) {
            mediaStatus.textContent = "Le fichier audio doit peser au maximum 50 Mo.";
            return;
        }
        if (file && kind === "video" && file.size > MAX_VIDEO_INPUT_BYTES) {
            mediaStatus.textContent = "La vidéo dépasse 2 Go : raccourcis-la, ou mets-la sur YouTube (non répertoriée) et colle le lien.";
            return;
        }
        addMediaButton.disabled = true;
        try {
            let audioUrl = mediaAudioUrl.value.trim();
            let videoUrl = mediaVideoUrl.value.trim();
            let imageUrl = "";
            // Vignette choisie par la rédaction : prioritaire sur l'image prise dans la vidéo.
            const thumbFile = kind === "video" ? mediaThumbFile.files[0] : null;
            if (thumbFile) {
                mediaStatus.textContent = "Envoi de la vignette…";
                imageUrl = await uploadImageFile(thumbFile);
            }
            if (file) {
                let fileToSend = file;
                if (kind === "video" && !imageUrl) {
                    mediaStatus.textContent = "Préparation de la couverture…";
                    try {
                        imageUrl = await captureCover();
                    } catch (error) {
                        // Sans couverture, le site affiche la première image de la vidéo.
                        console.warn("Couverture de la vidéo non créée.", error);
                    }
                }
                mediaProgress.hidden = false;
                mediaProgress.value = 0;
                if (kind === "video" && needsCompression(file)) {
                    try {
                        fileToSend = await compressVideo(file, (progress) => {
                            const percent = Math.round(progress * 100);
                            mediaProgress.value = percent;
                            mediaStatus.textContent = `Compression de la vidéo… ${percent} % (garde cet onglet ouvert)`;
                        });
                        mediaStatus.textContent = `Vidéo compressée : ${formatSize(file.size)} → ${formatSize(fileToSend.size)}.`;
                    } catch (error) {
                        // Échec de la compression : un fichier déjà sous 50 Mo part tel quel.
                        if (file.size > MAX_MEDIA_BYTES) throw error;
                        console.warn("Compression impossible, envoi du fichier d’origine.", error);
                        fileToSend = file;
                    }
                    mediaProgress.value = 0;
                }
                const uploadedUrl = await uploadFile(fileToSend, kind);
                if (kind === "video") videoUrl = uploadedUrl;
                else audioUrl = uploadedUrl;
            }
            mediaStatus.textContent = "Enregistrement…";
            const created = await requestJson("/api/admin/media", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    kind,
                    title: mediaTitle.value.trim(),
                    description: mediaDescription.value.trim(),
                    durationLabel: mediaDuration.value.trim(),
                    audioUrl,
                    videoUrl,
                    imageUrl
                })
            });
            mediaItems.unshift(created);
            renderMedia();
            mediaForm.reset();
            resetDropzones();
            syncMediaKind();
            mediaStatus.textContent = `« ${created.title} » est publié sur la page d’accueil.`;
        } catch (error) {
            mediaStatus.textContent = error.message;
        } finally {
            addMediaButton.disabled = false;
            mediaProgress.hidden = true;
        }
    });

    // ── Flux RSS de podcast (import automatique des épisodes) ──
    const podcastFeedForm = document.getElementById("podcast-feed-form");
    const podcastFeedList = document.getElementById("podcast-feed-list");
    const podcastFeedStatus = document.getElementById("podcast-feed-status");
    const podcastFeedName = document.getElementById("podcast-feed-name");
    const podcastFeedUrl = document.getElementById("podcast-feed-url");
    const addPodcastFeedButton = document.getElementById("add-podcast-feed");
    const importPodcastsButton = document.getElementById("import-podcasts");
    let podcastFeeds = [];

    function renderPodcastFeeds() {
        podcastFeedList.replaceChildren();
        if (!podcastFeeds.length) {
            podcastFeedList.append(Object.assign(document.createElement("p"), {
                className: "admin-empty", textContent: "Aucun flux de podcast suivi."
            }));
            return;
        }
        podcastFeeds.forEach((feed) => {
            const row = document.createElement("article");
            row.className = "admin-source";
            row.classList.toggle("is-paused", !feed.is_active);
            const copy = document.createElement("div");
            copy.className = "admin-article-copy";
            const meta = document.createElement("span");
            meta.className = "admin-article-category";
            meta.textContent = `Podcast${feed.is_active ? "" : " · en pause"}`;
            const name = document.createElement("h3");
            name.textContent = feed.name;
            const url = document.createElement("p");
            url.className = "admin-source-url";
            url.textContent = feed.feed_url;
            const state = document.createElement("p");
            state.className = "admin-source-state";
            if (feed.last_error) {
                state.classList.add("is-error");
                state.textContent = `Dernière lecture en erreur : ${feed.last_error}`;
            } else {
                state.textContent = feed.last_checked_at ? `Lu le ${relativeDate.format(new Date(feed.last_checked_at))}` : "Pas encore lu.";
            }
            copy.append(meta, name, url, state);
            const actions = document.createElement("div");
            actions.className = "admin-article-actions";
            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.textContent = feed.is_active ? "Mettre en pause" : "Réactiver";
            toggle.addEventListener("click", async () => {
                toggle.disabled = true;
                try {
                    const updated = await requestJson(`/api/admin/podcast-feeds/${encodeURIComponent(feed.id)}`, {
                        method: "PATCH", headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ isActive: !feed.is_active })
                    });
                    feed.is_active = updated.is_active;
                    renderPodcastFeeds();
                } catch (error) {
                    podcastFeedStatus.textContent = error.message;
                    toggle.disabled = false;
                }
            });
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "delete-article";
            remove.textContent = "Supprimer";
            remove.addEventListener("click", async () => {
                if (!window.confirm(`Ne plus suivre « ${feed.name} » ? Les épisodes déjà importés sont conservés.`)) return;
                try {
                    await requestJson(`/api/admin/podcast-feeds/${encodeURIComponent(feed.id)}`, { method: "DELETE" });
                    podcastFeeds = podcastFeeds.filter((other) => other.id !== feed.id);
                    renderPodcastFeeds();
                } catch (error) {
                    podcastFeedStatus.textContent = error.message;
                }
            });
            actions.append(toggle, remove);
            row.append(copy, actions);
            podcastFeedList.append(row);
        });
    }

    async function loadPodcastFeeds() {
        try {
            podcastFeeds = await requestJson("/api/admin/podcast-feeds", { cache: "no-store" });
            renderPodcastFeeds();
        } catch (error) {
            podcastFeedList.replaceChildren(Object.assign(document.createElement("p"), { className: "admin-empty", textContent: error.message }));
        }
    }

    podcastFeedForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        addPodcastFeedButton.disabled = true;
        podcastFeedStatus.textContent = "Lecture du flux et import des épisodes…";
        try {
            const created = await requestJson("/api/admin/podcast-feeds", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: podcastFeedName.value.trim(), feedUrl: podcastFeedUrl.value.trim() })
            });
            podcastFeeds.push(created);
            renderPodcastFeeds();
            podcastFeedForm.reset();
            podcastFeedStatus.textContent = `Flux ajouté : ${created.imported} épisode(s) importé(s) et publiés sur l’accueil.`;
            loadMedia();
            // L'import vient de lire le flux : on recharge pour afficher sa date de lecture.
            loadPodcastFeeds();
        } catch (error) {
            podcastFeedStatus.textContent = error.message;
        } finally {
            addPodcastFeedButton.disabled = false;
        }
    });

    importPodcastsButton.addEventListener("click", async () => {
        importPodcastsButton.disabled = true;
        podcastFeedStatus.textContent = "Recherche de nouveaux épisodes…";
        try {
            const report = await requestJson("/api/admin/podcast-feeds/import", { method: "POST" });
            const problems = report.failed?.length ? ` Problème : ${report.failed.map((item) => `${item.feed} — ${item.error}`).join(" · ")}` : "";
            podcastFeedStatus.textContent = report.feeds
                ? `${report.imported} nouvel(s) épisode(s) importé(s).${problems}`
                : "Aucun flux de podcast actif. Ajoute d’abord un flux.";
            loadMedia();
            loadPodcastFeeds();
        } catch (error) {
            podcastFeedStatus.textContent = error.message;
        } finally {
            importPodcastsButton.disabled = false;
        }
    });

    // ── Radio en direct : stations du mini-lecteur ──
    const radioForm = document.getElementById("radio-form");
    const radioList = document.getElementById("radio-list");
    const radioStatus = document.getElementById("radio-status");
    const addRadioButton = document.getElementById("add-radio");
    let radioStations = [];

    function renderRadio() {
        radioList.replaceChildren();
        if (!radioStations.length) {
            radioList.append(Object.assign(document.createElement("p"), { className: "admin-empty", textContent: "Aucune station." }));
            return;
        }
        radioStations.forEach((station) => {
            const row = document.createElement("article");
            row.className = "admin-source";
            row.classList.toggle("is-paused", !station.isActive);
            const copy = document.createElement("div");
            copy.className = "admin-article-copy";
            const meta = document.createElement("span");
            meta.className = "admin-article-category";
            meta.textContent = station.isActive ? "Proposée" : "Masquée";
            const name = document.createElement("h3");
            name.textContent = station.name;
            const url = document.createElement("p");
            url.className = "admin-source-url";
            url.textContent = station.streamUrl;
            copy.append(meta, name, url);
            const actions = document.createElement("div");
            actions.className = "admin-article-actions";
            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.textContent = station.isActive ? "Masquer" : "Proposer";
            toggle.addEventListener("click", async () => {
                toggle.disabled = true;
                try {
                    Object.assign(station, await requestJson(`/api/admin/radio/${encodeURIComponent(station.id)}`, {
                        method: "PATCH", headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ isActive: !station.isActive })
                    }));
                    renderRadio();
                } catch (error) {
                    radioStatus.textContent = error.message;
                    toggle.disabled = false;
                }
            });
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "delete-article";
            remove.textContent = "Supprimer";
            remove.addEventListener("click", async () => {
                if (!window.confirm(`Retirer « ${station.name} » de la radio ?`)) return;
                try {
                    await requestJson(`/api/admin/radio/${encodeURIComponent(station.id)}`, { method: "DELETE" });
                    radioStations = radioStations.filter((other) => other.id !== station.id);
                    renderRadio();
                } catch (error) {
                    radioStatus.textContent = error.message;
                }
            });
            actions.append(toggle, remove);
            row.append(copy, actions);
            radioList.append(row);
        });
    }

    async function loadRadio() {
        try {
            radioStations = await requestJson("/api/admin/radio", { cache: "no-store" });
            renderRadio();
        } catch (error) {
            radioList.replaceChildren(Object.assign(document.createElement("p"), { className: "admin-empty", textContent: error.message }));
        }
    }

    radioForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        addRadioButton.disabled = true;
        try {
            const created = await requestJson("/api/admin/radio", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: document.getElementById("radio-name").value.trim(),
                    streamUrl: document.getElementById("radio-stream").value.trim(),
                    websiteUrl: document.getElementById("radio-site").value.trim()
                })
            });
            radioStations.push(created);
            renderRadio();
            radioForm.reset();
            radioStatus.textContent = `« ${created.name} » est proposée dans le lecteur radio.`;
        } catch (error) {
            radioStatus.textContent = error.message;
        } finally {
            addRadioButton.disabled = false;
        }
    });

    // ── Newsletter : inscrits à la lettre du soir ──
    const newsletterList = document.getElementById("newsletter-list");
    const newsletterSummary = document.getElementById("newsletter-summary");
    const newsletterFilter = document.getElementById("newsletter-filter");
    const newsletterAdminStatus = document.getElementById("newsletter-admin-status");
    const exportNewsletterButton = document.getElementById("export-newsletter");
    const subscribedDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" });
    let subscribers = [];

    function renderNewsletter() {
        const active = subscribers.filter((item) => item.status === "subscribed").length;
        newsletterSummary.textContent = subscribers.length
            ? `${active} inscrit${active > 1 ? "s" : ""} actif${active > 1 ? "s" : ""}${subscribers.length - active ? ` · ${subscribers.length - active} désinscrit${subscribers.length - active > 1 ? "s" : ""}` : ""}.`
            : "Aucun inscrit pour le moment. Le formulaire est en bas de la page d’accueil.";
        exportNewsletterButton.disabled = active === 0;

        const query = newsletterFilter.value.trim().toLowerCase();
        const rows = subscribers.filter((item) => item.email.includes(query)).slice(0, 500);
        newsletterList.replaceChildren();
        if (!rows.length) {
            newsletterList.append(Object.assign(document.createElement("p"), {
                className: "admin-empty",
                textContent: subscribers.length ? "Aucune adresse ne correspond." : "Aucun inscrit pour le moment."
            }));
            return;
        }
        rows.forEach((item) => {
            const row = document.createElement("article");
            row.className = "admin-source";
            row.classList.toggle("is-paused", item.status !== "subscribed");
            const copy = document.createElement("div");
            copy.className = "admin-article-copy";
            const meta = document.createElement("span");
            meta.className = "admin-article-category";
            meta.textContent = item.status === "subscribed" ? "Inscrit" : "Désinscrit";
            const email = document.createElement("h3");
            email.textContent = item.email;
            const date = document.createElement("p");
            date.className = "admin-source-state";
            date.textContent = `Inscrit le ${subscribedDate.format(new Date(item.createdAt))}`
                + (item.unsubscribedAt ? ` · désinscrit le ${subscribedDate.format(new Date(item.unsubscribedAt))}` : "");
            copy.append(meta, email, date);
            const actions = document.createElement("div");
            actions.className = "admin-article-actions";
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "delete-article";
            remove.textContent = "Supprimer";
            remove.addEventListener("click", async () => {
                if (!window.confirm(`Supprimer définitivement ${item.email} de la liste ?`)) return;
                try {
                    await requestJson(`/api/admin/newsletter/${encodeURIComponent(item.id)}`, { method: "DELETE" });
                    subscribers = subscribers.filter((other) => other.id !== item.id);
                    renderNewsletter();
                    newsletterAdminStatus.textContent = "Adresse supprimée.";
                } catch (error) {
                    newsletterAdminStatus.textContent = error.message;
                }
            });
            actions.append(remove);
            row.append(copy, actions);
            newsletterList.append(row);
        });
    }

    async function loadNewsletter() {
        try {
            subscribers = await requestJson("/api/admin/newsletter", { cache: "no-store" });
            renderNewsletter();
        } catch (error) {
            newsletterSummary.textContent = error.message;
            newsletterList.replaceChildren(Object.assign(document.createElement("p"), { className: "admin-empty", textContent: error.message }));
        }
    }

    newsletterFilter.addEventListener("input", renderNewsletter);

    // Export des inscrits actifs, à importer dans un outil d'envoi (Brevo, Mailchimp…).
    exportNewsletterButton.addEventListener("click", () => {
        const lines = [["email", "inscrit_le"], ...subscribers
            .filter((item) => item.status === "subscribed")
            .map((item) => [item.email, item.createdAt.slice(0, 10)])];
        const csv = lines.map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\r\n");
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
        link.download = `newsletter-lenvers-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });

    // ── Lettre du jour : envoi via Brevo, interrupteur automatique, aperçu et historique ──
    const letterConfig = document.getElementById("letter-config");
    const letterAuto = document.getElementById("letter-auto");
    const letterTest = document.getElementById("letter-test");
    const letterSend = document.getElementById("letter-send");
    const letterPreviewToggle = document.getElementById("letter-preview-toggle");
    const letterPreview = document.getElementById("letter-preview");
    const letterFrame = document.getElementById("letter-frame");
    const letterSubject = document.getElementById("letter-subject");
    const letterStatus = document.getElementById("letter-status");
    const letterHistoryWrap = document.getElementById("letter-history-wrap");
    const letterHistory = document.getElementById("letter-history");
    const historyDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
    const KIND_LABELS = { auto: "Automatique", manual: "Manuel", test: "Test" };

    async function loadLetter() {
        let state;
        try {
            state = await requestJson("/api/admin/newsletter/issue", { cache: "no-store" });
        } catch (error) {
            letterConfig.textContent = error.message;
            letterConfig.classList.add("is-error");
            return;
        }
        letterConfig.classList.toggle("is-error", !state.configured);
        letterConfig.textContent = state.configured
            ? `Expéditeur : ${state.sender}. ${state.autoEnabled ? "La lettre part chaque jour à 18h avec les articles publiés dans la journée (rien n’est envoyé s’il n’y en a aucun)." : "Envoi automatique désactivé."}`
            : `Pour envoyer la lettre, il manque sur le serveur : ${state.missing.join(", ")}. Ajoute ces variables dans Netlify (et dans .env.local pour les essais).`;
        letterAuto.checked = state.autoEnabled;
        letterAuto.disabled = false;
        letterTest.disabled = !state.configured || !state.preview;
        letterSend.disabled = !state.configured;
        letterPreviewToggle.disabled = !state.preview;
        if (state.preview) {
            letterSubject.textContent = `Objet : ${state.preview.subject}${state.preview.fromToday ? "" : " — aperçu avec les derniers articles (aucun publié aujourd’hui)"}`;
            letterFrame.srcdoc = state.preview.html;
        }
        letterHistory.replaceChildren(...state.history.map((issue) => {
            const item = document.createElement("li");
            item.className = `is-${issue.status}`;
            const outcome = issue.status === "sent"
                ? `${issue.recipient_count} destinataire${issue.recipient_count > 1 ? "s" : ""}`
                : issue.status === "failed" ? `échec : ${issue.error || "erreur inconnue"}` : "non envoyée";
            item.textContent = `${historyDate.format(new Date(issue.created_at))} · ${KIND_LABELS[issue.kind] || issue.kind} · ${outcome} · ${issue.subject}`;
            return item;
        }));
        letterHistoryWrap.hidden = !state.history.length;
    }

    letterAuto.addEventListener("change", async () => {
        letterAuto.disabled = true;
        try {
            await requestJson("/api/admin/newsletter/issue", {
                method: "PATCH", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ autoEnabled: letterAuto.checked })
            });
            letterStatus.textContent = letterAuto.checked ? "Envoi automatique activé : prochaine lettre à 18h." : "Envoi automatique désactivé.";
            await loadLetter();
        } catch (error) {
            letterAuto.checked = !letterAuto.checked;
            letterStatus.textContent = error.message;
        } finally {
            letterAuto.disabled = false;
        }
    });

    async function sendLetter(action, button) {
        button.disabled = true;
        letterStatus.textContent = action === "test" ? "Envoi du test…" : "Envoi en cours…";
        try {
            const result = await requestJson("/api/admin/newsletter/issue", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action })
            });
            letterStatus.textContent = result.message;
        } catch (error) {
            letterStatus.textContent = error.message;
        } finally {
            button.disabled = false;
            loadLetter();
        }
    }

    letterTest.addEventListener("click", () => sendLetter("test", letterTest));
    letterSend.addEventListener("click", () => {
        const active = subscribers.filter((item) => item.status === "subscribed").length;
        if (!window.confirm(`Envoyer la lettre du jour maintenant à ${active} abonné${active > 1 ? "s" : ""} ? Fais d’abord un test si ce n’est pas déjà fait.`)) return;
        sendLetter("send", letterSend);
    });
    letterPreviewToggle.addEventListener("click", () => {
        letterPreview.hidden = !letterPreview.hidden;
        letterPreviewToggle.textContent = letterPreview.hidden ? "Voir l’aperçu" : "Masquer l’aperçu";
    });

    async function initialize() {
        showView(location.hash.slice(1) || "articles");
        await window.siteDataReady;
        loadMedia();
        loadPodcastFeeds();
        loadRadio();
        loadNewsletter();
        loadLetter();
        Object.entries(mediaData).forEach(([key, category]) => {
            const option = document.createElement("option");
            option.value = key;
            option.textContent = category.titre;
            categorySelect.append(option);
            sourceCategory.append(option.cloneNode(true));
        });
        loadSources();

        try {
            const articles = await requestJson("/api/admin/articles", { cache: "no-store" });
            homeArticles.splice(0, homeArticles.length, ...articles);
            storageNote.classList.remove("is-error");
            const drafts = articles.filter((article) => article.isPublished === false).length;
            storageNote.textContent = drafts
                ? `Les articles sont enregistrés dans Supabase. ${drafts} brouillon(s) à relire avant publication.`
                : "Les articles sont enregistrés dans Supabase et publiés sur le site.";
            renderArticles();
        } catch (error) {
            storageNote.classList.add("is-error");
            storageNote.textContent = error.message;
            setStatus("Impossible de charger les articles depuis Supabase.", "error");
            console.error("Chargement de l’administration Supabase impossible.", error);
            renderArticles();
        }
    }

    initialize();
})();