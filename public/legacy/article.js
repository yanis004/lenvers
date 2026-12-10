(() => {
    // Contenus extérieurs (X, YouTube, Vimeo…) : chargés seulement avec l'accord du lecteur (consent.js).
    // Sans ce module, rien d'extérieur ne se charge : un simple lien est proposé à la place.
    function withConsent(mount, provider, load, link) {
        const consent = window.lenversConsent;
        if (consent?.gate) { consent.gate(mount, provider, load, link); return; }
        if (!link) return;
        const open = document.createElement("a");
        open.className = "text-link";
        open.href = link;
        open.target = "_blank";
        open.rel = "noopener";
        open.textContent = "Voir le contenu sur le site d’origine ↗";
        mount.append(open);
    }

    // Script officiel de X (widgets.js) chargé une seule fois, et seulement si un article contient un bloc X.
    // Il transforme le « blockquote » en vrai tweet (texte, images, vidéo lisible).
    let xWidgetsAsked = false;
    function loadXWidgets(target) {
        const render = () => window.twttr?.widgets?.load?.(target);
        if (window.twttr?.widgets) { render(); return; }
        if (!xWidgetsAsked) {
            xWidgetsAsked = true;
            const script = document.createElement("script");
            script.id = "x-widgets-js";
            script.async = true;
            script.src = "https://platform.twitter.com/widgets.js";
            document.head.append(script);
        }
        // Le script peut mettre un instant à être prêt : on réessaie quelques secondes puis on abandonne.
        let tries = 0;
        const timer = setInterval(() => {
            if (window.twttr?.widgets) { clearInterval(timer); render(); }
            else if (++tries > 40) clearInterval(timer);
        }, 250);
    }

    // Lecture d'un flux vidéo « live » (.m3u8). Safari/iOS le lisent nativement ; ailleurs on charge hls.js.
    let hlsAsked = false;
    function playHls(video, src) {
        if (video.canPlayType("application/vnd.apple.mpegurl")) { video.src = src; return; }
        const start = () => {
            if (window.Hls && window.Hls.isSupported()) {
                const hls = new window.Hls({ liveDurationInfinity: true });
                hls.loadSource(src);
                hls.attachMedia(video);
            } else {
                video.src = src;
            }
        };
        if (window.Hls) { start(); return; }
        if (!hlsAsked) {
            hlsAsked = true;
            const script = document.createElement("script");
            script.id = "hls-js";
            script.async = true;
            script.src = "https://cdn.jsdelivr.net/npm/hls.js@1";
            document.head.append(script);
        }
        let tries = 0;
        const timer = setInterval(() => {
            if (window.Hls) { clearInterval(timer); start(); }
            else if (++tries > 40) clearInterval(timer);
        }, 250);
    }

    // Lecteur vidéo du direct (calé sur le côté) : flux .m3u8 dans notre lecteur, ou lien YouTube/autre en iframe.
    // Petit module encadré, avec un bouton « Masquer » pour ne jamais gêner la lecture.
    function buildLiveVideo(url, title) {
        const figure = document.createElement("figure");
        figure.className = "live-video";
        const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);

        // En-tête : badge « EN DIRECT » + bouton masquer/afficher (toujours visible, même replié).
        const head = document.createElement("div");
        head.className = "live-video-head";
        const tag = document.createElement("span");
        tag.className = "live-video-tag";
        tag.textContent = "En direct";
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "live-video-toggle";
        toggle.textContent = "Masquer";
        toggle.setAttribute("aria-expanded", "true");
        toggle.addEventListener("click", () => {
            const collapsed = figure.classList.toggle("is-collapsed");
            toggle.textContent = collapsed ? "Afficher" : "Masquer";
            toggle.setAttribute("aria-expanded", String(!collapsed));
        });
        head.append(tag, toggle);
        figure.append(head);

        // Zone vidéo (c'est elle qu'on replie).
        const media = document.createElement("div");
        media.className = "live-video-media";
        if (/\.m3u8(\?|#|$)/i.test(url)) {
            const player = document.createElement("video");
            player.controls = true;
            player.playsInline = true;
            player.preload = "metadata";
            media.append(player);
            playHls(player, url);
        } else {
            const frame = document.createElement("iframe");
            frame.src = yt ? `https://www.youtube-nocookie.com/embed/${yt[1]}` : url;
            frame.className = "live-video-frame";
            frame.loading = "lazy";
            frame.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture; fullscreen");
            frame.setAttribute("allowfullscreen", "");
            frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
            withConsent(media, yt ? "youtube" : "", () => media.append(frame), url);
        }
        figure.append(media);

        if (title && title.trim()) {
            const caption = document.createElement("figcaption");
            caption.textContent = title.trim();
            figure.append(caption);
        }
        return figure;
    }

    // Crédit d'une photo libre (« Auteur · Licence · Source ») : l'auteur renvoie vers la photo d'origine,
    // la licence vers son texte officiel, comme le demandent les licences Creative Commons.
    const photoPage = (src) => {
        try {
            const url = new URL(src);
            if (/(^|\.)wikimedia\.org$/.test(url.hostname)) {
                const parts = url.pathname.split("/");
                const thumb = parts.indexOf("thumb");
                const name = thumb > -1 ? parts[thumb + 3] : parts.at(-1);
                return name ? `https://commons.wikimedia.org/wiki/File:${name}` : "";
            }
            if (/(^|\.)staticflickr\.com$/.test(url.hostname)) {
                const id = url.pathname.split("/").at(-1).split("_")[0];
                return /^\d+$/.test(id) ? `https://www.flickr.com/photo.php?id=${id}` : "";
            }
            if (url.hostname === "images.pexels.com") {
                const id = url.pathname.match(/\/photos\/(\d+)\//)?.[1];
                return id ? `https://www.pexels.com/photo/${id}/` : "";
            }
        } catch { /* adresse illisible : crédit sans lien */ }
        return "";
    };
    const licenseDeed = (license) => {
        const cc = license.match(/^CC (BY(?:-SA)?) (\d\.\d)$/i);
        if (cc) return `https://creativecommons.org/licenses/${cc[1].toLowerCase()}/${cc[2]}/deed.fr`;
        if (/^CC0$/i.test(license)) return "https://creativecommons.org/publicdomain/zero/1.0/deed.fr";
        if (/^Domaine public$/i.test(license)) return "https://creativecommons.org/publicdomain/mark/1.0/deed.fr";
        return "";
    };
    const externalLink = (href, text) => Object.assign(document.createElement("a"), { href, textContent: text, target: "_blank", rel: "noopener noreferrer" });
    function appendPhotoCredit(target, article) {
        const credit = String(article.imageCredit || "");
        const page = photoPage(article.image);
        const parts = credit.split(" · ");
        if (!page || parts.length < 2) {
            target.textContent = `Photo : ${credit}`;
            return;
        }
        target.append("Photo : ", externalLink(page, parts[0]));
        parts.slice(1).forEach((part) => {
            const deed = licenseDeed(part);
            // Pexels demande un lien visible vers son site.
            const href = deed || (part === "Pexels" ? "https://www.pexels.com/fr-fr/" : "");
            target.append(" · ", href ? externalLink(href, part) : part);
        });
    }

    const render = async () => {
    await window.siteDataReady;
    const body = document.getElementById("article-content");
    const params = new URLSearchParams(window.location.search);
    const slug = params.get("slug");
    // Aperçu depuis l'administration : article lu dans le stockage local, non publié.
    let previewArticle = null;
    if (params.has("preview")) {
        try {
            const stored = JSON.parse(window.localStorage.getItem("lenvers-admin-preview") || "null");
            if (stored?.article && Array.isArray(stored.article.sections)) previewArticle = stored.article;
        } catch { /* aperçu illisible : page « introuvable » */ }
        if (previewArticle) {
            document.documentElement.classList.add("is-preview");
            const banner = document.createElement("div");
            banner.className = "preview-banner";
            banner.setAttribute("role", "status");
            banner.textContent = "Aperçu — cet article n’est pas encore publié. Les lecteurs le verront ainsi.";
            document.body.prepend(banner);
            const robots = document.createElement("meta");
            robots.name = "robots";
            robots.content = "noindex";
            document.head.append(robots);
        }
    }
    const article = previewArticle || (slug ? getArticleBySlug(slug) : null);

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
        // Photo libre choisie pour illustrer (pas prise sur les lieux) : on le dit, comme la presse.
        const illustration = /^photo d[’']illustration/i.test(alt) && /Wikimedia|Openverse|Flickr|Pexels/.test(article.imageCredit || "");
        figureCaption.replaceChildren(illustration ? "Photo d’illustration. " : genericCaption ? "" : alt);
        if (article.imageCredit) {
            const credit = document.createElement("span");
            credit.className = "figure-credit";
            appendPhotoCredit(credit, article);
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
    // Photo allégée ; si elle échoue, la photo d'origine, puis celle de la rubrique.
    const originalImage = article.image || "";
    image.addEventListener("error", () => {
        if (originalImage && image.src !== originalImage && !image.dataset.triedOriginal) {
            image.dataset.triedOriginal = "1";
            image.src = originalImage;
        }
    }, { capture: true });
    const heroSource = (article.image ? articleImageUrl(article, 1600) : "") || (category && category.image) || "";
    if (image.dataset.vt === "1") {
        // Arrivée par la transition : la vignette est déjà affichée, la version HD la remplace une fois chargée.
        // Remplacement seulement une fois l'image décodée : aucun clignotement, même pendant le vol.
        const sharp = new Image();
        sharp.src = heroSource;
        sharp.decode().then(() => { image.src = heroSource; }).catch(() => {
            sharp.onload = () => { image.src = heroSource; };
        });
    } else {
        image.src = heroSource;
    }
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

    // Signature : « Par Prénom Nom » quand l'article est signé, sinon la rédaction.
    const bylineAuthor = document.querySelector(".article-byline > span:first-child");
    if (bylineAuthor) {
        // Pastille aux initiales de l'auteur (ou « L’ » pour la rédaction), puis le nom.
        const initials = article.author
            ? article.author.split(/[\s-]+/).filter(Boolean).map((part) => part[0]).slice(0, 2).join("").toUpperCase()
            : "L’";
        const badge = document.createElement("span");
        badge.className = "byline-avatar";
        badge.setAttribute("aria-hidden", "true");
        badge.textContent = initials;
        const name = document.createElement("span");
        name.className = "byline-name";
        name.textContent = article.author ? `Par ${article.author}` : "La rédaction de L’envers";
        bylineAuthor.classList.add("byline-author");
        bylineAuthor.replaceChildren(badge, name);
    }
    // « Mis à jour » : quand l'article a été modifié au moins 10 minutes après sa publication.
    document.querySelector(".article-updated")?.remove();
    const editedTime = Date.parse(article.editedAt || "");
    const publishedTime = Date.parse(article.dateISO || article.date || "");
    if (Number.isFinite(editedTime) && (!Number.isFinite(publishedTime) || editedTime - publishedTime > 10 * 60000)) {
        const updated = document.createElement("time");
        updated.className = "article-updated";
        updated.dateTime = article.editedAt;
        const edited = new Date(editedTime);
        const sameDay = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeZone: "Europe/Paris" }).format(edited)
            === new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeZone: "Europe/Paris" }).format(new Date());
        const hour = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(edited).replace(":", " h ");
        const day = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" }).format(edited);
        updated.textContent = sameDay ? `Mis à jour à ${hour}` : `Mis à jour le ${day} à ${hour}`;
        date.after(updated);
    }

    // Texte avec liens : « [mots](https://adresse) » devient un lien cliquable.
    // Construit élément par élément (jamais d'HTML injecté) ; seuls http(s) sont acceptés.
    // Mise en forme saisie dans l'administration : [mots](https://lien), **gras**, *italique*.
    // Elles se combinent (lien en gras, italique dans un gras…). Un astérisque isolé reste tel quel.
    // Ordre des cas : lien, gras + italique (***…***), gras (**…**), italique (*…*, qui peut contenir du **gras**).
    const RICH = new RegExp([
        String.raw`\[([^\]\n]{1,300})\]\((https?:\/\/[^\s)]+)\)`,
        String.raw`\*\*\*(?=[^\s*])([^\n]*?[^\s*])\*\*\*`,
        String.raw`\*\*(?=[^\s*])([^\n]*?[^\s*])\*\*`,
        String.raw`\*(?=[^\s*])((?:\*\*[^*\n]+?\*\*|[^*\n])*?[^\s*])\*(?!\*)`
    ].join("|"), "g");
    function appendRichText(parent, text, depth = 0) {
        text = String(text);
        let last = 0;
        for (const match of text.matchAll(RICH)) {
            if (match.index > last) parent.append(text.slice(last, match.index));
            let node;
            let target;
            if (match[1] !== undefined) {
                node = target = document.createElement("a");
                node.href = match[2];
                try {
                    if (new URL(match[2]).host !== window.location.host) {
                        node.target = "_blank";
                        node.rel = "noopener noreferrer";
                    }
                } catch { /* adresse déjà validée par le motif */ }
            } else if (match[3] !== undefined) {
                node = document.createElement("strong");
                target = node.appendChild(document.createElement("em"));
            } else {
                node = target = document.createElement(match[4] !== undefined ? "strong" : "em");
            }
            const inner = match[1] ?? match[3] ?? match[4] ?? match[5];
            if (depth < 3) appendRichText(target, inner, depth + 1);
            else target.textContent = inner;
            parent.append(node);
            last = match.index + match[0].length;
        }
        if (last < text.length) parent.append(text.slice(last));
    }

    // Paragraphe ; ses lignes « * », « - » ou « • » deviennent une vraie liste à puces.
    function appendParagraph(parent, text) {
        const lines = String(text).split("\n").map((line) => line.trim()).filter(Boolean);
        const isNumbered = (line) => /^\d{1,3}[.)]\s+\S/.test(line);
        const isItem = (line) => /^[*\-•]\s+\S/.test(line) || isNumbered(line);
        if (!lines.some(isItem)) {
            const paragraph = document.createElement("p");
            appendRichText(paragraph, lines.join(" "));
            parent.append(paragraph);
            return;
        }
        let list = null;
        lines.forEach((line) => {
            if (isItem(line)) {
                // Liste numérotée (« 1. », « 2) ») ou à puces ; on change de liste si le type change.
                const tag = isNumbered(line) ? "OL" : "UL";
                if (!list || list.tagName !== tag) {
                    list = document.createElement(tag.toLowerCase());
                    list.className = "article-list";
                    if (tag === "OL") list.style.setProperty("--start", parseInt(line, 10) || 1);
                    parent.append(list);
                }
                const item = document.createElement("li");
                appendRichText(item, line.replace(/^(?:[*\-•]|\d{1,3}[.)])\s+/, ""));
                list.append(item);
            } else {
                list = null;
                const paragraph = document.createElement("p");
                appendRichText(paragraph, line);
                parent.append(paragraph);
            }
        });
    }


    // Vidéo « [video] https://… | Légende » : figure prête à insérer, ou null.
    function videoFigure(text) {
        const video = String(text).match(/^\[video\]\s*(\S+)\s*(?:\|\s*([\s\S]*))?$/i);
        if (video && /^https?:\/\//i.test(video[1])) {
            const url = video[1];
            const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);
            const vimeo = url.match(/vimeo\.com\/(\d+)/i);
            const figure = document.createElement("figure");
            figure.className = "article-inline-figure article-inline-video";
            if (yt || vimeo) {
                const frame = document.createElement("iframe");
                frame.src = yt
                    ? `https://www.youtube-nocookie.com/embed/${yt[1]}`
                    : `https://player.vimeo.com/video/${vimeo[1]}`;
                frame.loading = "lazy";
                frame.className = "article-video-frame";
                frame.setAttribute("allow", "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen");
                frame.setAttribute("allowfullscreen", "");
                frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
                withConsent(figure, yt ? "youtube" : "vimeo", () => figure.prepend(frame), url);
            } else {
                const player = document.createElement("video");
                player.src = url;
                player.controls = true;
                player.preload = "metadata";
                player.playsInline = true;
                // Vidéo verticale (filmée au téléphone) : lecteur étroit et centré, sans bandes noires.
                player.addEventListener("loadedmetadata", () => {
                    if (player.videoHeight > player.videoWidth) figure.classList.add("is-portrait");
                }, { once: true });
                figure.append(player);
            }
            // Miniature facultative en fin de ligne : « [video] lien | Légende | https://…image#format=9-16&cadrage=50-30 ».
            // format : proportions de la vidéo ; cadrage : point de l'image gardé visible (en %).
            let caption = (video[2] || "").trim();
            const poster = caption.match(/(?:^|\|)\s*(https?:\/\/\S+\.(?:jpe?g|png|webp|avif)(?:[?#]\S*)?)\s*$/i);
            const player = figure.querySelector("video");
            if (poster) caption = caption.slice(0, poster.index).trim();
            if (poster && player) {
                const [src, hash = ""] = poster[1].split("#");
                const options = new URLSearchParams(hash);
                const format = (options.get("format") || "16-9").match(/^(\d{1,2})-(\d{1,2})$/);
                const focus = (options.get("cadrage") || "50-50").match(/^(\d{1,3})-(\d{1,3})$/);
                const frame = document.createElement("div");
                frame.className = "article-video-poster-frame";
                frame.style.aspectRatio = format ? `${format[1]} / ${format[2]}` : "16 / 9";
                if (format && Number(format[1]) < Number(format[2])) frame.classList.add("is-portrait");
                player.preload = "none";
                const cover = document.createElement("button");
                cover.type = "button";
                cover.className = "article-video-poster";
                cover.setAttribute("aria-label", "Lire la vidéo");
                const image = document.createElement("img");
                image.src = src;
                image.alt = "";
                image.loading = "lazy";
                image.decoding = "async";
                image.setAttribute("data-no-focus", "");
                if (focus) image.style.objectPosition = `${focus[1]}% ${focus[2]}%`;
                // Miniature d'un autre format que la vidéo, sans cadrage choisi : affichée en entier
                // sur un fond flou d'elle-même, plutôt que coupée sur les bords.
                const frameRatio = format ? Number(format[1]) / Number(format[2]) : 16 / 9;
                image.addEventListener("load", () => {
                    const ratio = image.naturalWidth / image.naturalHeight;
                    if (options.get("cadrage") || !ratio || Math.abs(ratio - frameRatio) / frameRatio < 0.06) return;
                    const fill = document.createElement("img");
                    fill.className = "article-video-poster-fill";
                    fill.src = image.currentSrc || image.src;
                    fill.alt = "";
                    fill.setAttribute("aria-hidden", "true");
                    cover.classList.add("is-fitted");
                    cover.insertBefore(fill, image);
                }, { once: true });
                const play = document.createElement("span");
                play.className = "article-video-play";
                play.setAttribute("aria-hidden", "true");
                cover.append(image, play);
                cover.addEventListener("click", () => {
                    cover.remove();
                    player.play().catch(() => {});
                });
                player.replaceWith(frame);
                frame.append(player, cover);
            }
            if (caption) {
                const figcaption = document.createElement("figcaption");
                appendRichText(figcaption, caption);
                figure.append(figcaption);
            }
            return figure;
        }
        return null;
    }

    body.replaceChildren();
    const boxes = article.sections.filter((section) => section.encadre);

    // Article en direct : le type vaut « Direct » (ou « En direct », « Live »).
    // Les sections deviennent des mises à jour horodatées, affichées de la plus récente
    // à la plus ancienne. Le titre de la section sert d'heure (« 15h42 », « 16 h 03 »…).
    const isLive = /^\s*(en\s+)?direct\b|^\s*live\b/i.test(article.type || "");
    // « Direct terminé » : même mise en page que le direct (dernier bloc en haut, horodatage par bloc),
    // mais pastille calme plutôt que « EN DIRECT » pulsant, puisqu'il n'y a plus de mises à jour.
    const isLiveEnded = isLive && /termin/i.test(article.type || "");
    document.documentElement.classList.toggle("is-live-article", isLive);
    let liveSections = article.sections.filter((section) => !section.encadre);
    if (isLive) {
        // La « conduite » (section sans titre ou « À retenir ») reste en tête, inchangée.
        // Les autres sections sont retournées : la dernière ajoutée s'affiche en haut.
        const intros = [];
        const updates = [];
        liveSections.forEach((section) => {
            const titre = String(section.titre || "").trim();
            if (!titre || titre === "À retenir") intros.push(section);
            else updates.push(section);
        });
        liveSections = [...intros, ...updates.reverse()];

        // Bandeau haut : « EN DIRECT · Dernière mise à jour à HH h MM ».
        // Direct terminé : « Le direct est terminé · Dernière mise à jour à HH h MM », sans pulsation.
        const liveHead = document.createElement("div");
        liveHead.className = isLiveEnded ? "live-head is-ended" : "live-head";
        const pulse = document.createElement("span");
        pulse.className = "live-pulse";
        pulse.setAttribute("aria-hidden", "true");
        const label = document.createElement("span");
        label.className = "live-head-label";
        label.textContent = isLiveEnded ? "Le direct est terminé" : "En direct";
        const stamp = document.createElement("span");
        stamp.className = "live-head-stamp";
        const refreshStamp = () => {
            const editedTime = Date.parse(article.editedAt || article.dateISO || article.date || "");
            if (!Number.isFinite(editedTime)) { stamp.textContent = isLiveEnded ? "Dernière mise à jour inconnue" : "Actualisé en continu"; return; }
            const h = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date(editedTime)).replace(":", " h ");
            stamp.textContent = `Dernière mise à jour à ${h}`;
        };
        refreshStamp();
        liveHead.append(pulse, label, stamp);
        body.append(liveHead);

        // Lecteur du direct : « [direct-video] https://….m3u8 | Titre », placé une fois, calé en haut/sur le côté.
        let liveVideo = null;
        liveSections.forEach((section) => {
            section.paragraphes = section.paragraphes.filter((paragraph) => {
                const match = !liveVideo && String(paragraph).match(/^\[direct-video\]\s*(\S+)\s*(?:\|\s*([\s\S]*))?$/i);
                if (match && /^https?:\/\//i.test(match[1])) { liveVideo = buildLiveVideo(match[1], match[2] || ""); return false; }
                return true;
            });
        });
        if (liveVideo) {
            // Sous la signature « La rédaction de L'envers », en bloc fixe (ne suit pas le défilement).
            const byline = document.querySelector(".article-byline");
            if (byline && byline.parentNode) byline.after(liveVideo);
            else body.insertBefore(liveVideo, body.firstChild);
        }
    }

    liveSections.forEach((section, order) => {
        // Partie sans titre et sans texte (ex. intro qui ne contenait que le lecteur du direct) : on n'affiche rien.
        if (!String(section.titre || "").trim() && !section.paragraphes.filter((p) => String(p).trim()).length) return;
        const sectionElement = document.createElement("section");
        // Encarts « À lire en plus » d'un direct : posés ENTRE deux blocs (après la section), pas dedans.
        const afterSection = [];
        // Partie sans titre (introduction) ou ancien titre par défaut « À retenir » : pas d'intertitre.
        const titre = String(section.titre || "").trim();
        if (isLive && titre && titre !== "À retenir") {
            // Mise à jour horodatée : badge « heure » + le titre devient le cœur du bloc.
            sectionElement.classList.add("live-update");
            if (order === (liveSections.findIndex((s) => String(s.titre || "").trim() && String(s.titre || "").trim() !== "À retenir"))) {
                sectionElement.classList.add("is-latest");
            }
            const stamp = document.createElement("div");
            stamp.className = "live-stamp";
            const dot = document.createElement("span");
            dot.className = "live-stamp-dot";
            dot.setAttribute("aria-hidden", "true");
            const timeLabel = document.createElement("time");
            timeLabel.className = "live-stamp-time";
            timeLabel.textContent = titre;
            stamp.append(dot, timeLabel);
            sectionElement.append(stamp);
        } else if (titre && titre !== "À retenir") {
            const heading = document.createElement("h2");
            heading.textContent = titre;
            sectionElement.append(heading);
        } else {
            sectionElement.classList.add("is-intro");
        }
        section.paragraphes.forEach((text) => {
            // Photo dans le texte : « [image] https://… | Légende facultative ».
            const image = String(text).match(/^\[image\]\s*(\S+)\s*(?:\|\s*([\s\S]*))?$/i);
            if (image && /^https?:\/\//i.test(image[1])) {
                const figure = document.createElement("figure");
                figure.className = "article-inline-figure";
                const photo = document.createElement("img");
                photo.src = image[1];
                photo.loading = "lazy";
                photo.decoding = "async";
                photo.alt = (image[2] || "").trim();
                photo.setAttribute("data-no-focus", "");
                figure.append(photo);
                const caption = (image[2] || "").trim();
                if (caption) {
                    const figcaption = document.createElement("figcaption");
                    appendRichText(figcaption, caption);
                    figure.append(figcaption);
                }
                sectionElement.append(figure);
                return;
            }
            // Vidéo dans le texte : « [video] https://… | Légende ». Fichier direct (.mp4/.webm) ou lien YouTube/Vimeo.
            const videoBlock = videoFigure(text);
            if (videoBlock) {
                sectionElement.append(videoBlock);
                return;
            }
            // Tweet ou vidéo X affiché depuis son lien : « [x] https://x.com/…/status/… » (ou le lien seul).
            const xEmbed = String(text).trim().match(/^(?:\[x\]\s*)?(https?:\/\/(?:twitter\.com|x\.com|mobile\.twitter\.com)\/[A-Za-z0-9_]+\/status\/\d+)(?:[/?#]\S*)?$/i);
            if (xEmbed) {
                const wrap = document.createElement("div");
                wrap.className = "article-x-embed";
                const quote = document.createElement("blockquote");
                quote.className = "twitter-tweet";
                quote.setAttribute("data-dnt", "true");
                quote.setAttribute("data-conversation", "none");
                if (document.documentElement.dataset.theme === "dark") quote.setAttribute("data-theme", "dark");
                const link = document.createElement("a");
                link.href = xEmbed[1].replace(/^http:/i, "https:").replace(/mobile\.twitter\.com/i, "x.com");
                quote.append(link);
                wrap.append(quote);
                sectionElement.append(wrap);
                withConsent(wrap, "x", () => loadXWidgets(wrap), link.href);
                return;
            }
            // Tweet intégré : « [tweet] Texte du tweet | Prénom Nom (@handle) | 8 déc. 2026, 14 h 03 »
            // Les séparateurs sont des « | ». Le lien « Voir sur X » apparaît si un @handle est présent.
            const tweet = String(text).match(/^\[tweet\]\s*([\s\S]+?)\s*\|\s*([^|]{1,120}?)\s*\|\s*([^|]{1,80})\s*$/i);
            if (tweet) {
                const card = document.createElement("figure");
                card.className = "article-tweet";
                const head = document.createElement("header");
                head.className = "article-tweet-head";
                const logo = document.createElement("span");
                logo.className = "article-tweet-logo";
                logo.setAttribute("aria-hidden", "true");
                logo.textContent = "𝕏";
                const who = document.createElement("div");
                who.className = "article-tweet-who";
                const authorText = tweet[2].trim();
                const handleMatch = authorText.match(/@([A-Za-z0-9_]{1,20})/);
                const authorName = authorText.replace(/\s*\(?@([A-Za-z0-9_]{1,20})\)?\s*/, "").trim() || "—";
                const name = document.createElement("p");
                name.className = "article-tweet-name";
                name.textContent = authorName;
                who.append(name);
                if (handleMatch) {
                    const handle = document.createElement("p");
                    handle.className = "article-tweet-handle";
                    handle.textContent = `@${handleMatch[1]}`;
                    who.append(handle);
                }
                head.append(logo, who);
                const body = document.createElement("blockquote");
                body.className = "article-tweet-body";
                appendRichText(body, tweet[1].trim());
                const foot = document.createElement("footer");
                foot.className = "article-tweet-foot";
                const time = document.createElement("time");
                time.textContent = tweet[3].trim();
                foot.append(time);
                if (handleMatch) {
                    const link = document.createElement("a");
                    link.className = "article-tweet-link";
                    link.href = `https://x.com/${handleMatch[1]}`;
                    link.target = "_blank";
                    link.rel = "noopener noreferrer";
                    link.textContent = "Voir sur X ↗";
                    foot.append(link);
                }
                card.append(head, body, foot);
                sectionElement.append(card);
                return;
            }
            // À lire en plus : « [lire] slug | Titre » — encart cliquable vers un article lié
            // (ou « [lire] https://… | Titre » pour un lien externe). Le titre est facultatif.
            const readMore = String(text).match(/^\[lire\]\s*(\S+)\s*(?:\|\s*([\s\S]*))?$/i);
            if (readMore) {
                const target = readMore[1];
                const external = /^https?:\/\//i.test(target);
                const slug = external ? "" : target.replace(/^.*[?&]slug=/i, "").replace(/^\/+/, "").replace(/[?#].*$/, "");
                const linked = (!external && typeof homeArticles !== "undefined")
                    ? homeArticles.find((item) => item.slug === slug) : null;
                const card = document.createElement("a");
                card.className = "article-read-more";
                card.href = external ? target : `article.html?slug=${encodeURIComponent(slug)}`;
                if (external) {
                    card.target = "_blank";
                    card.rel = "noopener noreferrer";
                }
                // Vignette de l'article lié (si on le retrouve dans les données du site).
                const thumbSrc = linked && typeof articleImageUrl === "function" ? articleImageUrl(linked, 400) : "";
                if (thumbSrc) {
                    const thumb = document.createElement("img");
                    thumb.className = "article-read-more-thumb";
                    thumb.src = thumbSrc;
                    thumb.alt = "";
                    thumb.loading = "lazy";
                    thumb.decoding = "async";
                    thumb.setAttribute("data-no-focus", "");
                    thumb.addEventListener("error", () => { thumb.remove(); card.classList.remove("has-thumb"); });
                    card.classList.add("has-thumb");
                    card.append(thumb);
                }
                const copy = document.createElement("span");
                copy.className = "article-read-more-body";
                const tag = document.createElement("span");
                tag.className = "article-read-more-tag";
                tag.textContent = "À lire en plus";
                const title = document.createElement("span");
                title.className = "article-read-more-title";
                title.textContent = (readMore[2] || "").trim() || linked?.titre || "Lire l’article";
                copy.append(tag, title);
                const arrow = document.createElement("span");
                arrow.className = "article-read-more-arrow";
                arrow.setAttribute("aria-hidden", "true");
                arrow.textContent = "→";
                card.append(copy, arrow);
                // Direct : l'encart se place dans l'espace entre ce bloc et le suivant.
                if (isLive) {
                    card.classList.add("is-between");
                    afterSection.push(card);
                } else {
                    sectionElement.append(card);
                }
                return;
            }
            // Chiffre clé : « [chiffre] 42 % | des Lillois prennent le métro » (séparateur | ou —).
            // Plusieurs chiffres à la suite se rangent côte à côte.
            const stat = String(text).match(/^\[chiffre\]\s*(.+?)\s+[|—–]\s+(.+)$/i);
            if (stat) {
                let group = sectionElement.lastElementChild;
                if (!group?.classList.contains("article-stats")) {
                    group = document.createElement("div");
                    group.className = "article-stats";
                    sectionElement.append(group);
                }
                const figure = document.createElement("figure");
                figure.className = "article-stat";
                const value = document.createElement("p");
                value.className = "article-stat-value";
                value.textContent = stat[1].trim();
                const label = document.createElement("p");
                label.className = "article-stat-label";
                appendRichText(label, stat[2].trim());
                figure.append(value, label);
                group.append(figure);
                group.classList.toggle("is-many", group.children.length > 1);
                return;
            }
            // Citation mise en valeur : paragraphe qui commence par « > », auteur après « — ».
            const quote = /^>\s*/.test(text) ? text.replace(/^>\s*/, "") : null;
            if (quote !== null) {
                const block = document.createElement("blockquote");
                block.className = "article-quote";
                const split = quote.match(/^(.*\S)\s+[—–-]\s+([^—–]{2,80})$/);
                const words = document.createElement("p");
                appendRichText(words, split ? split[1] : quote);
                block.append(words);
                if (split) {
                    const who = document.createElement("footer");
                    who.textContent = split[2].trim();
                    block.append(who);
                }
                sectionElement.append(block);
                return;
            }
            appendParagraph(sectionElement, text);
        });
        body.append(sectionElement);
        // Encarts « À lire en plus » du direct : insérés après le bloc, dans l'espace vers le bloc suivant.
        afterSection.forEach((element) => body.append(element));
    });

    // Encadrés : en bas de l'article, chacun dans son cadre.
    boxes.forEach((box) => {
        const aside = document.createElement("aside");
        aside.className = "article-box";
        const titre = String(box.titre || "").trim();
        if (titre) {
            const heading = document.createElement("h3");
            heading.className = "article-box-title";
            heading.textContent = titre;
            aside.append(heading);
        }
        let team = null;
        box.paragraphes.forEach((text) => {
            // « Qui a fait quoi » : « [membre] photo | Nom | Rôle ». Les membres qui se suivent sont regroupés.
            const member = String(text).match(/^\[membre\]\s*(\S+)\s*\|\s*([^|]+?)\s*(?:\|\s*([\s\S]*))?$/i);
            if (member && /^https?:\/\//i.test(member[1])) {
                if (!team) {
                    team = document.createElement("ul");
                    team.className = "article-box-team";
                    aside.append(team);
                }
                const item = document.createElement("li");
                item.className = "article-box-member";
                const photo = document.createElement("img");
                photo.src = member[1];
                photo.alt = "";
                photo.loading = "lazy";
                photo.decoding = "async";
                photo.setAttribute("data-no-focus", "");
                const name = document.createElement("strong");
                name.textContent = member[2].trim();
                item.append(photo, name);
                if ((member[3] || "").trim()) {
                    const role = document.createElement("span");
                    appendRichText(role, member[3].trim());
                    item.append(role);
                }
                team.append(item);
                return;
            }
            team = null;
            const videoBlock = videoFigure(text);
            if (videoBlock) {
                aside.append(videoBlock);
                return;
            }
            const image = String(text).match(/^\[image\]\s*(\S+)\s*(?:\|\s*([\s\S]*))?$/i);
            if (image && /^https?:\/\//i.test(image[1])) {
                const figure = document.createElement("figure");
                figure.className = "article-inline-figure";
                const photo = document.createElement("img");
                photo.src = image[1];
                photo.loading = "lazy";
                photo.decoding = "async";
                photo.alt = (image[2] || "").trim();
                photo.setAttribute("data-no-focus", "");
                figure.append(photo);
                if ((image[2] || "").trim()) {
                    const figcaption = document.createElement("figcaption");
                    appendRichText(figcaption, image[2].trim());
                    figure.append(figcaption);
                }
                aside.append(figure);
                return;
            }
            appendParagraph(aside, text);
        });
        body.append(aside);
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
        if (article.generatedBy) {
            const charter = document.createElement("a");
            charter.href = "qui-sommes-nous.html#charte-ia";
            charter.textContent = "Notre charte IA";
            credit.append(" ", charter, ".");
        }
        body.append(credit);
    }

    const wordCount = body.textContent.trim().split(/\s+/).filter(Boolean).length;
    const readingMinutes = Math.max(1, Math.ceil(wordCount / 220));
    document.getElementById("article-reading-time").textContent = `${readingMinutes} min de lecture`;

    const progress = document.querySelector(".reading-progress");
    const progressFill = progress.querySelector("span");
    // Avancement aussi tracé sous l'en-tête flottant, et temps de lecture restant en pastille.
    document.documentElement.classList.add("has-reading-progress");
    let timeLeft = document.querySelector(".read-left");
    if (!timeLeft) {
        timeLeft = document.createElement("div");
        timeLeft.className = "read-left";
        timeLeft.setAttribute("aria-hidden", "true");
        document.body.append(timeLeft);
    }
    // Anneau d'avancement (rempli par --read) et texte ; le chiffre défile quand une minute passe.
    timeLeft.replaceChildren();
    const timeRing = document.createElement("span");
    timeRing.className = "read-left-ring";
    const timeText = document.createElement("span");
    timeText.className = "read-left-text";
    timeLeft.append(timeRing, timeText);
    let shownLeft = "";
    const setTimeLeft = (text) => {
        if (text === shownLeft) return;
        const changed = shownLeft !== "";
        shownLeft = text;
        timeText.textContent = text;
        if (!changed) return;
        timeText.classList.remove("is-tick");
        void timeText.offsetWidth;
        timeText.classList.add("is-tick");
    };
    let finishedShown = false;
    let finishedTimer = 0;
    let ticking = false;
    const updateProgress = () => {
        // 0 % quand le texte entre dans l'écran, 100 % quand sa fin atteint le bas de l'écran.
        const articleTop = body.getBoundingClientRect().top + window.scrollY;
        const start = articleTop - window.innerHeight;
        const end = articleTop + body.offsetHeight - window.innerHeight;
        const percentage = Math.min(100, Math.max(0, ((window.scrollY - start) / Math.max(1, end - start)) * 100));
        progressFill.style.transform = `scaleX(${percentage / 100})`;
        progress.setAttribute("aria-valuenow", String(Math.round(percentage)));
        document.documentElement.style.setProperty("--read", String(percentage / 100));

        const reading = window.scrollY > articleTop - window.innerHeight * 0.3 && percentage > 1;
        if (percentage >= 99.5) {
            if (!finishedShown) {
                finishedShown = true;
                setTimeLeft("Article terminé");
                timeLeft.classList.add("is-visible", "is-done");
                window.clearTimeout(finishedTimer);
                finishedTimer = window.setTimeout(() => timeLeft.classList.remove("is-visible"), 2600);
            }
        } else {
            if (percentage < 97) finishedShown = false;
            window.clearTimeout(finishedTimer);
            const left = readingMinutes * (1 - percentage / 100);
            setTimeLeft(left < 1 ? "Moins d’une minute" : `${Math.ceil(left)} min restante${Math.ceil(left) > 1 ? "s" : ""}`);
            timeLeft.classList.remove("is-done");
            timeLeft.classList.toggle("is-visible", reading && !document.documentElement.classList.contains("reading-mode"));
        }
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
    const others = homeArticles.filter((item) => item.slug !== article.slug && item.isPublished !== false);
    const sameSection = others.filter((item) => item.categoryKey && item.categoryKey === article.categoryKey);
    const recent = (a, b) => (Date.parse(b.dateISO || b.date) || 0) - (Date.parse(a.dateISO || a.date) || 0);
    // « La suite » (fin d'article, reading.js) : l'article suivant, puis les plus récents de la même rubrique,
    // puis les plus récents du site. Un seul endroit décide, pour qu'aucun article n'apparaisse deux fois.
    const suite = [];
    const addTo = (list, item, max) => { if (item && list.length < max && !list.some((chosen) => chosen.slug === item.slug)) list.push(item); };
    addTo(suite, sameSection[0] || others[0], 3);
    [...sameSection].sort(recent).forEach((item) => addTo(suite, item, 3));
    [...others].sort(recent).forEach((item) => addTo(suite, item, 3));
    window.currentArticleSuite = suite;
    // « Ailleurs sur L'envers » : trois articles récents d'autres rubriques, jamais ceux de « La suite ».
    const elsewhere = [];
    const taken = (item) => suite.some((chosen) => chosen.slug === item.slug);
    [...others].sort(recent).filter((item) => item.categoryKey !== article.categoryKey && !taken(item)).forEach((item) => addTo(elsewhere, item, 3));
    [...others].sort(recent).filter((item) => !taken(item)).forEach((item) => addTo(elsewhere, item, 3));
    elsewhere.forEach((item) => related.append(createRelatedCard(item)));
    related.closest(".related-articles")?.toggleAttribute("hidden", !elsewhere.length);
    const relatedTitle = document.getElementById("related-title");
    if (relatedTitle) relatedTitle.textContent = "Ailleurs sur L’envers";
    if (typeof window.decorateSavedArticleCards === "function") window.decorateSavedArticleCards();
    // Signal pour les outils de lecture (écoute, taille du texte, fin d'article…).
    // Couleur de la rubrique pour la page (étiquette, point, barre de lecture).
    if (article.categoryKey) document.documentElement.dataset.cat = article.categoryKey;
    window.currentArticle = article;
    window.currentArticleNext = sameSection[0] || others[0] || null;
    window.dispatchEvent(new CustomEvent("lenvers:article-ready", { detail: { article } }));
    };

    function createRelatedCard(item) {
        const link = document.createElement("a");
        link.className = "related-card";
        link.href = `article.html?slug=${encodeURIComponent(item.slug)}`;
        const img = document.createElement("img");
        img.src = articleImageUrl(item, 800);
        img.alt = item.alt || "";
        img.loading = "lazy";
        img.decoding = "async";
        const label = document.createElement("span");
        label.textContent = item.categorie;
        const title = document.createElement("h3");
        title.textContent = item.titre;
        link.append(img, label, title);
        return link;
    }

    // Le script est en fin de page : tout ce qu'il remplit existe déjà. On affiche l'article
    // dès que possible ; en attendant, des squelettes animés occupent la place (classe « data-pending »).
    render();
})();