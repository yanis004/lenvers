// ==========================================================================
// VITRINE — L'envers
// 1. Photos : aperçu flou dans les couleurs de la photo pendant son chargement
// 2. Photo d'un article en plein écran : zoom au pincement, double-toucher, glisser vers le bas pour fermer
// 3. « En direct » et « Alerte info » : sur iPhone, pastille façon Dynamic Island (accrochée au vrai îlot
//    dans l'appli installée) ; ailleurs, bandeaux classiques. Pastille de l'icône effacée à l'ouverture
// 4. Accueil sur ordinateur : colonne « Le fil » (dernières infos et leur heure)
// Chaque partie ne s'active que si la page s'y prête.
// ==========================================================================
(() => {
    "use strict";

    const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const haptic = (pattern) => window.lenversHaptic?.(pattern);
    const make = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    };
    const SPRING = "cubic-bezier(0.32, 0.72, 0, 1)";

    // ── 1. Aperçu flou des photos ─────────────────────────────────────────
    // Les photos servies par le site (/api/img/<article>/<largeur>/<version>) existent aussi en 32 px :
    // cette miniature, étirée, sert de fond flou jusqu'à l'arrivée de la vraie photo.
    const PROXY = /^\/api\/img\/([^/]+)\/(\d+)\/([^/?#]+)$/;
    const blurUp = (img) => {
        if (img.dataset.lqip || (img.complete && img.naturalWidth)) return;
        let path;
        try { path = new URL(img.getAttribute("src") || "", location.href).pathname; } catch { return; }
        const match = path.match(PROXY);
        if (!match || match[2] === "32") return;
        img.dataset.lqip = "1";
        img.style.backgroundImage = `url("/api/img/${match[1]}/32/${match[3]}")`;
        img.classList.add("lqip");
        const clear = () => {
            img.classList.remove("lqip");
            img.classList.add("lqip-done");
            // Le fond est retiré après le fondu, pour qu'il ne transparaisse jamais.
            window.setTimeout(() => { img.style.backgroundImage = ""; }, 500);
        };
        img.addEventListener("load", clear, { once: true });
        img.addEventListener("error", clear, { once: true });
    };
    const scanImages = (root) => {
        if (root.tagName === "IMG") blurUp(root);
        root.querySelectorAll?.("img[src*='/api/img/']").forEach(blurUp);
    };

    // ── 1 bis. Couleur de rubrique sur chaque lien d'article ──────────────
    // Le lien reçoit data-cat (politique, sports…) : le CSS colore l'étiquette de rubrique qu'il contient.
    let categoryBySlug = null;
    const categoryOf = (slug) => {
        if (!categoryBySlug) {
            const list = typeof homeArticles !== "undefined" ? homeArticles : [];
            if (!list.length) return "";
            categoryBySlug = new Map(list.map((article) => [article.slug, article.categoryKey]));
        }
        return categoryBySlug.get(slug) || "";
    };
    window.addEventListener("lenvers:data-loaded", () => { categoryBySlug = null; scanLinks(document); });
    const tagLink = (link) => {
        if (link.dataset.cat) return;
        const slug = (link.getAttribute("href") || "").match(/[?&]slug=([^&#]+)/)?.[1];
        const key = slug ? categoryOf(decodeURIComponent(slug)) : "";
        if (key) link.dataset.cat = key;
    };
    function scanLinks(root) {
        if (root.tagName === "A" && root.matches("a[href*='article.html?slug=']")) tagLink(root);
        root.querySelectorAll?.("a[href*='article.html?slug=']").forEach(tagLink);
    }

    scanImages(document);
    Promise.resolve(window.siteDataReady).then(() => scanLinks(document));
    new MutationObserver((mutations) => {
        mutations.forEach((mutation) => mutation.addedNodes.forEach((node) => {
            if (node.nodeType !== 1) return;
            scanImages(node);
            scanLinks(node);
        }));
    }).observe(document.documentElement, { childList: true, subtree: true });

    // ── 2. Photo en plein écran ───────────────────────────────────────────
    const articlePhoto = document.getElementById("article-image");
    if (articlePhoto) {
        articlePhoto.classList.add("is-zoomable");
        articlePhoto.tabIndex = 0;
        articlePhoto.setAttribute("role", "button");
        articlePhoto.setAttribute("aria-label", "Agrandir la photo");
        const open = () => openViewer(articlePhoto);
        articlePhoto.addEventListener("click", open);
        articlePhoto.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); }
        });
    }

    function bigSource(img) {
        const src = img.currentSrc || img.src;
        try {
            const url = new URL(src, location.href);
            const match = url.pathname.match(PROXY);
            if (match) return `/api/img/${match[1]}/1600/${match[3]}`;
        } catch { /* adresse illisible : la photo affichée */ }
        return src;
    }

    function openViewer(source) {
        if (document.querySelector(".photo-viewer") || !source.naturalWidth) return;
        haptic(10);
        const viewer = make("div", "photo-viewer");
        viewer.setAttribute("role", "dialog");
        viewer.setAttribute("aria-modal", "true");
        viewer.setAttribute("aria-label", "Photo en plein écran");
        const backdrop = make("div", "pv-backdrop");
        const photo = make("img", "pv-img");
        photo.src = source.currentSrc || source.src;
        photo.alt = source.alt || "";
        photo.draggable = false;
        const close = make("button", "pv-close");
        close.type = "button";
        close.setAttribute("aria-label", "Fermer");
        close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
        // Légende de l'article (texte, puis crédit) : « Légende · Photo : Auteur ».
        const captionSource = document.getElementById("article-image-caption");
        const captionText = [...(captionSource?.childNodes || [])].filter((node) => node.nodeType === 3).map((node) => node.textContent).join("").trim();
        const captionCredit = captionSource?.querySelector(".figure-credit")?.textContent.trim() || "";
        const caption = make("p", "pv-caption", [captionText, captionCredit].filter(Boolean).join(" · "));
        const hint = make("p", "pv-hint", "Pince pour zoomer · glisse vers le bas pour fermer");
        viewer.append(backdrop, photo, close, caption, hint);
        document.body.append(viewer);
        document.documentElement.classList.add("pv-open");
        const previousFocus = document.activeElement;

        // Taille d'affichage : la photo entière, centrée, avec une marge.
        const ratio = source.naturalWidth / source.naturalHeight;
        let base = { width: 0, height: 0, left: 0, top: 0 };
        const layout = () => {
            const maxWidth = window.innerWidth - 24;
            const maxHeight = window.innerHeight - 140;
            const width = Math.min(maxWidth, maxHeight * ratio);
            const height = width / ratio;
            base = { width, height, left: (window.innerWidth - width) / 2, top: (window.innerHeight - height) / 2 };
            Object.assign(photo.style, { width: `${width}px`, height: `${height}px`, left: `${base.left}px`, top: `${base.top}px` });
        };
        layout();

        // Version haute définition chargée en arrière-plan.
        const hd = new Image();
        hd.onload = () => { photo.src = hd.src; };
        hd.src = bigSource(source);

        // Ouverture : la photo part de sa place dans l'article (même cadrage), puis s'agrandit.
        const flight = (reverse, startTransform = "none") => {
            const rect = source.getBoundingClientRect();
            const visible = rect.bottom > 0 && rect.top < window.innerHeight;
            if (calm() || !visible) return null;
            const scale = Math.max(rect.width / base.width, rect.height / base.height);
            const dx = rect.left + rect.width / 2 - (base.left + base.width / 2);
            const dy = rect.top + rect.height / 2 - (base.top + base.height / 2);
            const insetX = Math.max(0, (base.width - rect.width / scale) / 2);
            const insetY = Math.max(0, (base.height - rect.height / scale) / 2);
            const from = { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, clipPath: `inset(${insetY}px ${insetX}px round ${18 / scale}px)` };
            const to = { transform: startTransform, clipPath: "inset(0px 0px round 0px)" };
            return photo.animate(reverse ? [to, from] : [from, to], { duration: reverse ? 340 : 460, easing: SPRING, fill: "forwards" });
        };
        source.style.visibility = "hidden";
        flight(false);
        viewer.classList.add("is-open");

        // Gestes : pincer (zoom), glisser (déplacer si zoomé, sinon fermer vers le bas), double-toucher.
        const state = { scale: 1, x: 0, y: 0 };
        const pointers = new Map();
        let gesture = null;
        let lastTap = 0;
        const apply = (animated) => {
            photo.getAnimations().forEach((animation) => animation.cancel());
            photo.style.transition = animated ? `transform 380ms ${SPRING}` : "none";
            photo.style.transform = `translate(${state.x}px, ${state.y}px) scale(${state.scale})`;
        };
        const clampPan = () => {
            const maxX = Math.max(0, (base.width * state.scale - window.innerWidth) / 2 + 20);
            const maxY = Math.max(0, (base.height * state.scale - window.innerHeight) / 2 + 20);
            state.x = Math.min(maxX, Math.max(-maxX, state.x));
            state.y = Math.min(maxY, Math.max(-maxY, state.y));
        };
        const zoomAt = (clientX, clientY, scale) => {
            const cx = clientX - window.innerWidth / 2;
            const cy = clientY - window.innerHeight / 2;
            const factor = scale / state.scale;
            state.x = cx - (cx - state.x) * factor;
            state.y = cy - (cy - state.y) * factor;
            state.scale = scale;
            if (scale === 1) { state.x = 0; state.y = 0; }
            clampPan();
        };
        const distance = () => {
            const [a, b] = [...pointers.values()];
            return Math.hypot(a.x - b.x, a.y - b.y);
        };
        const middle = () => {
            const [a, b] = [...pointers.values()];
            return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        };

        viewer.addEventListener("pointerdown", (event) => {
            if (event.target.closest(".pv-close")) return;
            viewer.setPointerCapture?.(event.pointerId);
            pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
            if (pointers.size === 2) {
                gesture = { type: "pinch", startDistance: distance(), startScale: state.scale, startMiddle: middle(), startX: state.x, startY: state.y };
            } else if (pointers.size === 1) {
                gesture = { type: state.scale > 1 ? "pan" : "swipe", startX: event.clientX, startY: event.clientY, x: state.x, y: state.y, time: performance.now(), moved: false, onPhoto: event.target === photo };
            }
        });
        viewer.addEventListener("pointermove", (event) => {
            if (!pointers.has(event.pointerId) || !gesture) return;
            pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
            if (gesture.type === "pinch" && pointers.size === 2) {
                const scale = Math.min(4, Math.max(1, gesture.startScale * distance() / gesture.startDistance));
                const mid = middle();
                state.scale = gesture.startScale;
                state.x = gesture.startX;
                state.y = gesture.startY;
                zoomAt(gesture.startMiddle.x, gesture.startMiddle.y, scale);
                state.x += mid.x - gesture.startMiddle.x;
                state.y += mid.y - gesture.startMiddle.y;
                clampPan();
                apply(false);
                return;
            }
            const dx = event.clientX - gesture.startX;
            const dy = event.clientY - gesture.startY;
            if (Math.hypot(dx, dy) > 6) gesture.moved = true;
            if (gesture.type === "pan") {
                state.x = gesture.x + dx;
                state.y = gesture.y + dy;
                clampPan();
                apply(false);
            } else if (gesture.type === "swipe" && gesture.moved) {
                // Vers le bas : la photo suit le doigt et rapetisse, le fond s'éclaircit.
                const down = Math.max(0, dy);
                const shrink = 1 - Math.min(0.25, down / 1600);
                photo.getAnimations().forEach((animation) => animation.cancel());
                photo.style.transition = "none";
                photo.style.transform = `translate(${dx * 0.6}px, ${dy}px) scale(${shrink})`;
                backdrop.style.opacity = String(1 - Math.min(0.85, down / 420));
                viewer.classList.toggle("is-dragging", down > 0);
            }
        });
        const release = (event) => {
            if (!pointers.has(event.pointerId)) return;
            pointers.delete(event.pointerId);
            if (!gesture) return;
            if (gesture.type === "pinch") {
                if (pointers.size < 2) {
                    if (state.scale < 1.05) { state.scale = 1; state.x = 0; state.y = 0; }
                    apply(true);
                    gesture = null;
                }
                return;
            }
            const dy = event.clientY - gesture.startY;
            const elapsed = performance.now() - gesture.time;
            if (gesture.type === "swipe" && gesture.moved) {
                viewer.classList.remove("is-dragging");
                if (dy > 110 || (dy > 40 && dy / elapsed > 0.6)) { shut(); return; }
                backdrop.style.opacity = "";
                state.scale = 1; state.x = 0; state.y = 0;
                apply(true);
            } else if (!gesture.moved) {
                // Toucher : double-toucher = zoom ×2,5 à cet endroit (ou retour) ; toucher le fond = fermer.
                const now = performance.now();
                if (now - lastTap < 300) {
                    lastTap = 0;
                    zoomAt(event.clientX, event.clientY, state.scale > 1 ? 1 : 2.5);
                    apply(true);
                    haptic(8);
                } else {
                    lastTap = now;
                    if (!gesture.onPhoto && state.scale === 1) {
                        const tapTime = now;
                        window.setTimeout(() => { if (lastTap === tapTime) shut(); }, 300);
                    }
                }
            }
            gesture = null;
        };
        viewer.addEventListener("pointerup", release);
        viewer.addEventListener("pointercancel", release);
        viewer.addEventListener("wheel", (event) => {
            event.preventDefault();
            const scale = Math.min(4, Math.max(1, state.scale * (event.deltaY < 0 ? 1.12 : 1 / 1.12)));
            zoomAt(event.clientX, event.clientY, scale);
            apply(false);
        }, { passive: false });
        const onKey = (event) => { if (event.key === "Escape") shut(); };
        document.addEventListener("keydown", onKey);
        const onResize = () => { layout(); state.scale = 1; state.x = 0; state.y = 0; apply(false); };
        window.addEventListener("resize", onResize);
        close.addEventListener("click", () => shut());
        close.focus({ preventScroll: true });

        // Le bouton « retour » du téléphone ferme la photo au lieu de quitter l'article.
        history.pushState({ photoViewer: true }, "");
        let closing = false;
        const onPop = () => finish();
        window.addEventListener("popstate", onPop);
        function shut() {
            if (closing) return;
            if (history.state?.photoViewer) history.back();
            else finish();
        }
        function finish() {
            if (closing) return;
            closing = true;
            window.removeEventListener("popstate", onPop);
            document.removeEventListener("keydown", onKey);
            window.removeEventListener("resize", onResize);
            viewer.classList.remove("is-open");
            viewer.classList.add("is-closing");
            const zoomed = state.scale > 1;
            const done = () => {
                source.style.visibility = "";
                viewer.remove();
                document.documentElement.classList.remove("pv-open");
                if (previousFocus?.focus) previousFocus.focus({ preventScroll: true });
            };
            // Retour à sa place dans l'article, depuis l'endroit où le doigt l'a lâchée.
            // Photo zoomée : simple fondu (le trajet inverse serait déroutant).
            const current = photo.style.transform || "none";
            photo.getAnimations().forEach((animation) => animation.cancel());
            photo.style.transition = "none";
            photo.style.transform = "none";
            const back = zoomed ? null : flight(true, current);
            if (back) back.finished.then(done, done);
            else {
                photo.style.transform = current;
                photo.style.transition = "opacity 200ms ease";
                photo.style.opacity = "0";
                window.setTimeout(done, 200);
            }
        }
    }

    // ── 3. « En direct » et « Alerte info » ───────────────────────────────
    // iPhone : pastille façon Dynamic Island.
    //   · Appli installée sur un iPhone à îlot (14 Pro et suivants) : elle entoure le vrai îlot
    //     et s'étire depuis lui (le site passe sous la barre d'état, voir la classe « ios-app »).
    //   · Safari, ou iPhone sans îlot : sous l'en-tête, avec un lien pour installer l'appli.
    // Autres appareils (Android, ordinateur) : bandeaux classiques en haut de page.
    // Pendant un direct, la pastille vérifie chaque minute s'il y a un nouveau message et s'ouvre un instant.
    const ISLAND_SEEN = "lenvers-island-seen";
    const DISMISSED = "lenvers-breaking-dismissed";
    const isIPhone = /iPhone|iPod/.test(navigator.userAgent) || window.__lenversForceIPhone === true;
    const inFrame = (() => { try { return window.top !== window; } catch { return true; } })();
    const timeLabel = (iso) => {
        const date = new Date(iso);
        if (!iso || Number.isNaN(date.getTime())) return "";
        const age = Date.now() - date.getTime();
        if (age < 60000) return "À l’instant";
        if (age < 3600000) return `Il y a ${Math.round(age / 60000)} min`;
        return new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(date);
    };
    // Hauteur de la barre d'état : 0 dans Safari, environ 59 points dans l'appli d'un iPhone à îlot
    // (47 sur un iPhone à encoche, 20 sur un iPhone à bouton).
    const safeTop = () => {
        if (typeof window.__lenversSafeTop === "number") return window.__lenversSafeTop;
        const probe = make("div");
        probe.style.cssText = "position:fixed;top:0;left:0;width:0;visibility:hidden;padding-top:env(safe-area-inset-top)";
        document.body.append(probe);
        const value = parseFloat(getComputedStyle(probe).paddingTop) || 0;
        probe.remove();
        return value;
    };
    const currentAntenne = () => {
        const antenne = window.siteAntenne || {};
        const live = location.pathname.endsWith("/direct.html") ? null : antenne.live;
        let dismissed = "";
        try { dismissed = sessionStorage.getItem(DISMISSED) || ""; } catch { /* stockage indisponible */ }
        const breaking = antenne.breaking && Date.parse(antenne.breaking.until) > Date.now() && dismissed !== antenne.breaking.id
            ? antenne.breaking : null;
        return { live, breaking };
    };
    const dismissBreaking = (breaking) => {
        try { sessionStorage.setItem(DISMISSED, breaking.id); } catch { /* idem */ }
    };

    // Bandeaux classiques (hors iPhone)
    function renderBanners({ live, breaking }) {
        const banners = [];
        if (live) {
            const link = make("a", "antenne-banner is-live");
            link.href = `direct.html?slug=${encodeURIComponent(live.slug)}`;
            const arrow = make("span", "antenne-arrow", "→");
            arrow.setAttribute("aria-hidden", "true");
            link.append(make("span", "antenne-tag", "En direct"), make("span", "antenne-text", live.title), arrow);
            banners.push(link);
        }
        if (breaking) {
            const box = make("div", "antenne-banner is-breaking");
            box.setAttribute("role", "status");
            const inner = make(breaking.url ? "a" : "span", "antenne-main");
            if (breaking.url) inner.href = breaking.url;
            inner.append(make("span", "antenne-tag", "Alerte info"), make("span", "antenne-text", breaking.text));
            const close = make("button", "antenne-close", "×");
            close.type = "button";
            close.setAttribute("aria-label", "Masquer l’alerte");
            close.addEventListener("click", () => { dismissBreaking(breaking); box.remove(); });
            box.append(inner, close);
            banners.unshift(box);
        }
        const anchor = document.querySelector(".masthead-meta") || document.querySelector(".main-header");
        if (anchor && banners.length) anchor.before(...banners);
    }

    let livePoll = null;
    function renderIsland() {
        document.querySelectorAll(".island, .antenne-banner").forEach((node) => node.remove());
        window.clearInterval(livePoll);
        const { live, breaking } = currentAntenne();
        if (!live && !breaking) return;
        if (!isIPhone) { renderBanners({ live, breaking }); return; }
        const header = document.querySelector(".main-header");
        if (!header) return;

        const installed = navigator.standalone === true || document.documentElement.classList.contains("ios-app");
        // Îlot : appli installée, fenêtre principale (pas le cadre de l'écoute radio), barre d'état haute.
        const anchored = installed && !inFrame && safeTop() >= 51;

        const island = make("div", `island ${breaking ? "is-breaking" : "is-live"}${anchored ? " is-anchored" : ""}`);
        const pill = make("button", "island-pill");
        pill.type = "button";
        pill.setAttribute("aria-expanded", "false");
        // À droite de l'îlot (pastille accrochée) : trois barres qui ondulent (direct) ou « ! » (alerte).
        const trail = make("span", "island-trail");
        trail.setAttribute("aria-hidden", "true");
        trail.append(make("i"), make("i"), make("i"));
        pill.append(make("span", "island-dot"), make("span", "island-tag", breaking ? "Alerte" : "Direct"), make("span", "island-text", breaking ? breaking.text : live.title), trail);
        pill.setAttribute("aria-label", `${breaking ? "Alerte info" : "En direct"} : ${breaking ? breaking.text : live.title}. Afficher le détail`);

        const more = make("div", "island-more");
        const inner = make("div", "island-inner");
        if (breaking) {
            const block = make("div", "island-block");
            const kicker = make("p", "island-kicker");
            kicker.append(make("span", "island-dot"), " Alerte info");
            block.append(kicker, make("p", "island-title", breaking.text));
            const actions = make("div", "island-actions");
            if (breaking.url) {
                const read = make("a", "island-cta", "Lire →");
                read.href = breaking.url;
                actions.append(read);
            }
            const hide = make("button", "island-secondary", "Masquer");
            hide.type = "button";
            hide.addEventListener("click", (event) => {
                event.stopPropagation();
                dismissBreaking(breaking);
                island.classList.add("is-leaving");
                window.setTimeout(renderIsland, 320);
            });
            actions.append(hide);
            block.append(actions);
            inner.append(block);
        }
        let latest = null;
        if (live) {
            const block = make("div", "island-block");
            const kicker = make("p", "island-kicker");
            kicker.append(make("span", "island-dot"), " En direct");
            latest = make("p", "island-latest");
            block.append(kicker, make("p", "island-title", live.title), latest);
            const follow = make("a", "island-cta", "Suivre le direct →");
            follow.href = `direct.html?slug=${encodeURIComponent(live.slug)}`;
            const actions = make("div", "island-actions");
            actions.append(follow);
            block.append(actions);
            inner.append(block);
        }
        // Safari sur iPhone : l'appli installée accroche la pastille au Dynamic Island et reçoit les alertes.
        if (!installed && typeof window.lenversInstallGuide === "function") {
            const install = make("button", "island-install", "Installer l’appli pour suivre les directs depuis le Dynamic Island");
            install.type = "button";
            install.addEventListener("click", (event) => {
                event.stopPropagation();
                setOpen(false);
                window.lenversInstallGuide();
            });
            inner.append(install);
        }
        more.append(inner);
        island.append(pill, more);
        (anchored ? document.body : header).append(island);

        // Pastille accrochée : la hauteur ouverte suit le contenu (Safari n'anime pas « height: auto »).
        const measure = () => {
            if (!anchored) return;
            island.style.setProperty("--island-open-height", `${Math.ceil(50 + inner.scrollHeight + 6)}px`);
        };
        let closeTimer = 0;
        function setOpen(open, { auto = false } = {}) {
            window.clearTimeout(closeTimer);
            if (open) measure();
            island.classList.toggle("is-open", open);
            pill.setAttribute("aria-expanded", String(open));
            if (open && !auto) haptic(10);
            if (auto && open) closeTimer = window.setTimeout(() => {
                if (!island.matches(":focus-within")) setOpen(false);
            }, 4200);
        }
        pill.addEventListener("click", (event) => {
            event.stopPropagation();
            setOpen(!island.classList.contains("is-open"));
        });
        island.addEventListener("click", (event) => event.stopPropagation());
        document.addEventListener("click", () => setOpen(false));
        document.addEventListener("keydown", (event) => { if (event.key === "Escape") setOpen(false); });

        // Dernier message du direct (et vérification chaque minute tant que la page est affichée).
        let lastPostId = "";
        const showPost = (post) => {
            if (!latest || !post) return;
            latest.replaceChildren(make("time", "island-time", timeLabel(post.createdAt)), document.createTextNode(` ${String(post.body || "").replace(/\s+/g, " ").slice(0, 180)}`));
        };
        const checkLive = async (announce) => {
            if (!live || document.visibilityState !== "visible") return;
            try {
                const response = await fetch(`/api/live?slug=${encodeURIComponent(live.slug)}`, { cache: "no-store" });
                const result = await response.json().catch(() => ({}));
                if (result.event && result.event.status !== "live") { renderIsland(); return; } // direct terminé
                const post = (result.posts || [])[0];
                if (!post) return;
                showPost(post);
                if (announce && lastPostId && post.id !== lastPostId && !island.classList.contains("is-open")) {
                    // Nouveau message : la pastille bondit et s'ouvre quelques secondes, comme une Activité en direct.
                    island.classList.remove("is-bump");
                    void island.offsetWidth;
                    island.classList.add("is-bump");
                    setOpen(true, { auto: true });
                }
                lastPostId = post.id;
            } catch { /* sans réseau : la pastille garde le dernier message */ }
        };
        if (live) {
            checkLive(false);
            livePoll = window.setInterval(() => checkLive(true), 60000);
        }

        // Apparition, puis ouverture automatique la première fois (par sujet et par visite).
        requestAnimationFrame(() => requestAnimationFrame(() => island.classList.add("is-in")));
        const key = `${breaking?.id || ""}|${live?.slug || ""}`;
        let seen = "";
        try { seen = sessionStorage.getItem(ISLAND_SEEN) || ""; } catch { /* idem */ }
        if (seen !== key) {
            try { sessionStorage.setItem(ISLAND_SEEN, key); } catch { /* idem */ }
            window.setTimeout(() => setOpen(true, { auto: true }), 800);
        }
    }
    window.lenversRenderIsland = renderIsland;
    Promise.resolve(window.siteDataReady).then(renderIsland);

    // Pastille rouge sur l'icône de l'appli (notification reçue) : effacée dès qu'on ouvre L'envers.
    if ("clearAppBadge" in navigator) {
        const clearBadge = () => {
            if (document.visibilityState !== "visible") return;
            navigator.clearAppBadge().catch(() => {});
            caches?.open("lenvers-meta").then((cache) => cache.delete("/__badge")).catch(() => {});
        };
        clearBadge();
        document.addEventListener("visibilitychange", clearBadge);
    }

    // ── 4. Accueil sur ordinateur : colonne « Le fil » ─────────────────────
    const hero = document.querySelector(".hero-section");
    if (hero && document.getElementById("home-articles")) {
        let feed = Array.isArray(window.lenversLiveFeed) ? window.lenversLiveFeed : [];
        const clock = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
        const day = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });
        const dayFormat = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" });
        const dayKey = (date) => dayFormat.format(date);
        const when = (iso) => {
            const date = new Date(iso);
            if (Number.isNaN(date.getTime())) return "";
            const key = dayKey(date);
            if (key === dayKey(new Date())) return clock.format(date);
            if (key === dayKey(new Date(Date.now() - 86400000))) return "Hier";
            return day.format(date).replace(".", "");
        };
        const renderFil = () => {
            const side = hero.querySelector(".une-side");
            if (!side) return;
            side.querySelector(".fil-side")?.remove();
            const own = (typeof homeArticles !== "undefined" ? homeArticles : [])
                .filter((article) => article.slug && article.isPublished !== false)
                .map((article) => ({ title: article.titre, href: `article.html?slug=${encodeURIComponent(article.slug)}`, source: "L’envers", at: article.dateISO || article.date, own: true }));
            const outside = feed.map((item) => ({ title: item.title, href: item.link, source: item.source, at: item.publishedAt, own: false }));
            const items = [...own, ...outside]
                .filter((item) => item.title && item.href && !Number.isNaN(Date.parse(item.at)))
                .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
                .slice(0, 14);
            if (!items.length) return;
            const box = make("section", "fil-side");
            box.setAttribute("aria-labelledby", "fil-side-title");
            const head = make("div", "fil-side-head");
            const title = make("h2", "fil-side-title");
            title.id = "fil-side-title";
            title.append(make("span", "fil-side-dot"), "Le fil");
            head.append(title, make("span", "fil-side-updated", `Mis à jour à ${clock.format(new Date())}`));
            const list = make("ol", "fil-side-list");
            items.forEach((item) => {
                const row = make("li", item.own ? "is-own" : "");
                const link = make("a", "fil-side-item");
                link.href = item.href;
                if (!item.own) { link.target = "_blank"; link.rel = "noopener noreferrer"; }
                const time = make("time", "fil-side-time", when(item.at));
                time.dateTime = item.at;
                const copy = make("span", "fil-side-copy");
                copy.append(make("span", "fil-side-source", item.source), make("span", "fil-side-text", item.title));
                link.append(time, copy);
                row.append(link);
                list.append(row);
            });
            box.append(head, list);
            side.append(box);
        };
        window.addEventListener("lenvers:live-feed", (event) => { feed = event.detail || []; renderFil(); });
        Promise.resolve(window.siteDataReady).then(renderFil);
        // La colonne « Aussi à la une » est reconstruite quand les données complètes arrivent : on suit.
        new MutationObserver(() => { if (!hero.querySelector(".fil-side")) renderFil(); }).observe(hero, { childList: true });
    }

    // ── 5. Accueil : « Reprendre la lecture » ─────────────────────────────
    // Le dernier article quitté en cours de route (lu entre 8 et 92 %, ces 10 derniers jours) :
    // une pastille au-dessus de la une, qui rouvre l'article à l'endroit où l'on s'était arrêté.
    const renderResume = () => {
        const heroSection = document.querySelector(".hero-section");
        if (!heroSection || document.querySelector(".resume-chip")) return;
        let positions = {};
        try { positions = JSON.parse(localStorage.getItem("lenvers-reading-positions") || "{}") || {}; } catch { return; }
        const list = typeof homeArticles !== "undefined" ? homeArticles : [];
        const entry = Object.entries(positions)
            .filter(([, value]) => value && value.ratio > 0.08 && value.ratio < 0.92 && Date.now() - value.at < 10 * 86400000)
            .sort((a, b) => b[1].at - a[1].at)
            .map(([slug, value]) => ({ article: list.find((item) => item.slug === slug && item.isPublished !== false), value }))
            .find((candidate) => candidate.article);
        if (!entry) return;
        const percent = Math.round(entry.value.ratio * 100);
        const wrap = make("div", "resume-chip");
        const link = make("a", "resume-link");
        link.href = `article.html?slug=${encodeURIComponent(entry.article.slug)}`;
        link.style.setProperty("--p", String(percent));
        const ring = make("span", "resume-ring");
        ring.setAttribute("aria-hidden", "true");
        const text = make("span", "resume-text");
        text.append(make("span", "resume-kicker", "Reprendre la lecture"), make("span", "resume-title", entry.article.titre));
        link.append(ring, text, make("span", "resume-pct", `${percent} %`));
        link.setAttribute("aria-label", `Reprendre la lecture : ${entry.article.titre}, lu à ${percent} %`);
        link.addEventListener("click", () => { try { sessionStorage.setItem("lenvers-resume-go", entry.article.slug); } catch { /* stockage indisponible */ } });
        const forget = make("button", "resume-close", "×");
        forget.type = "button";
        forget.setAttribute("aria-label", "Ne plus proposer cet article");
        forget.addEventListener("click", () => {
            try {
                const all = JSON.parse(localStorage.getItem("lenvers-reading-positions") || "{}") || {};
                delete all[entry.article.slug];
                localStorage.setItem("lenvers-reading-positions", JSON.stringify(all));
            } catch { /* stockage indisponible */ }
            wrap.classList.add("is-leaving");
            window.setTimeout(() => wrap.remove(), 260);
            haptic(8);
        });
        wrap.append(link, forget);
        heroSection.before(wrap);
    };
    Promise.resolve(window.siteDataReady).then(renderResume);
})();
