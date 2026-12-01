// ==========================================================================
// EXPÉRIENCE « APPLI » — L'envers
// 1. Confettis (jeu réussi, inscription à la lettre)
// 2. Compteurs qui défilent comme un compteur mécanique
// 3. « L'essentiel » : les sujets du jour en cartes plein écran, façon story
// 4. Appui long sur une carte d'article : aperçu en verre (lire, garder, partager)
// 5. Tirer pour actualiser : les lettres ƎЯS se retournent (téléphone)
// Chaque partie ne s'active que si la page s'y prête ; rien ne casse ailleurs.
// ==========================================================================
(() => {
    "use strict";

    const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const touchDevice = window.matchMedia("(pointer: coarse)").matches;
    const haptic = (pattern) => window.lenversHaptic?.(pattern);
    const toast = (text, kind) => window.lenversToast?.(text, kind);
    const articles = () => (typeof homeArticles !== "undefined" ? homeArticles : []);
    const findArticle = (slug) => articles().find((item) => item.slug === slug);
    const slugOf = (href) => {
        try { return new URL(href, location.href).searchParams.get("slug") || ""; } catch { return ""; }
    };
    const imageOf = (article, width) => (typeof articleImageUrl === "function" ? articleImageUrl(article, width) : article.image) || "";
    const byDate = (a, b) => (Date.parse(b.dateISO || b.date) || 0) - (Date.parse(a.dateISO || a.date) || 0);
    const make = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    };

    // ── 1. Confettis ──────────────────────────────────────────────────────
    window.lenversConfetti = (origin = {}) => {
        if (calm()) return;
        const canvas = make("canvas", "confetti-canvas");
        canvas.setAttribute("aria-hidden", "true");
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = innerWidth * ratio;
        canvas.height = innerHeight * ratio;
        document.body.append(canvas);
        const context = canvas.getContext("2d");
        context.scale(ratio, ratio);
        const colors = ["#73272d", "#a8434b", "#d3e4f1", "#ffffff", "#f2c6c9", "#8d3a40"];
        const x0 = origin.x ?? innerWidth / 2;
        const y0 = origin.y ?? innerHeight * 0.38;
        const pieces = Array.from({ length: 110 }, () => {
            const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1;
            const speed = 7 + Math.random() * 9;
            return {
                x: x0, y: y0,
                vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
                w: 5 + Math.random() * 6, h: 8 + Math.random() * 8,
                spin: (Math.random() - 0.5) * 0.4, turn: Math.random() * Math.PI,
                color: colors[Math.floor(Math.random() * colors.length)]
            };
        });
        const started = performance.now();
        const frame = (now) => {
            const age = now - started;
            context.clearRect(0, 0, innerWidth, innerHeight);
            pieces.forEach((piece) => {
                piece.vy += 0.32;
                piece.vx *= 0.985;
                piece.vy *= 0.985;
                piece.x += piece.vx;
                piece.y += piece.vy;
                piece.turn += piece.spin;
                context.save();
                context.globalAlpha = Math.max(0, 1 - age / 2200);
                context.translate(piece.x, piece.y);
                context.rotate(piece.turn);
                context.scale(1, Math.cos(piece.turn * 2));
                context.fillStyle = piece.color;
                context.fillRect(-piece.w / 2, -piece.h / 2, piece.w, piece.h);
                context.restore();
            });
            if (age < 2200) requestAnimationFrame(frame);
            else canvas.remove();
        };
        requestAnimationFrame(frame);
    };

    // ── 2. Compteurs qui défilent ─────────────────────────────────────────
    // <span class="count-up" data-to="9">9</span> : chaque chiffre descend d'un rouleau, en décalé.
    const rollNumber = (node) => {
        if (node.dataset.rolled) return;
        node.dataset.rolled = "1";
        const value = String(node.dataset.to ?? node.textContent).trim();
        if (calm() || !/^\d+$/.test(value)) return;
        node.setAttribute("aria-label", value);
        node.textContent = "";
        node.classList.add("odometer");
        [...value].forEach((digit, index) => {
            const wheel = make("span", "odo-digit");
            wheel.setAttribute("aria-hidden", "true");
            const strip = make("span", "odo-strip", "0123456789".split("").join("\n"));
            strip.style.setProperty("--digit", digit);
            strip.style.transitionDelay = `${index * 90}ms`;
            wheel.append(strip);
            node.append(wheel);
        });
        requestAnimationFrame(() => requestAnimationFrame(() => node.classList.add("is-rolled")));
    };
    const counterWatcher = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            counterWatcher.unobserve(entry.target);
            rollNumber(entry.target);
        });
    }, { threshold: 0.6 }) : null;
    const watchCounters = (root = document) => root.querySelectorAll?.(".count-up:not([data-rolled])").forEach((node) => {
        if (counterWatcher) counterWatcher.observe(node);
        else rollNumber(node);
    });
    watchCounters();
    new MutationObserver((mutations) => mutations.forEach((mutation) => mutation.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        if (node.matches?.(".count-up")) watchCounters(node.parentElement || document);
        else watchCounters(node);
    }))).observe(document.body, { childList: true, subtree: true });

    // ── 3. « L'essentiel » en cartes ──────────────────────────────────────
    const STORY_MS = 7000;
    const pickEssentials = () => {
        const seen = new Set();
        return [...articles()].filter((article) => article.slug && article.image && !seen.has(article.slug) && seen.add(article.slug))
            .sort(byDate).slice(0, 5);
    };

    const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";
    // Titre découpé en mots : ils apparaissent l'un après l'autre (montée, fondu, mise au point).
    const wordTitle = (text) => {
        const title = make("h2", "story-title");
        title.setAttribute("aria-label", text);
        text.split(/\s+/).filter(Boolean).forEach((word, position) => {
            const span = make("span", "story-word", word);
            span.setAttribute("aria-hidden", "true");
            span.style.setProperty("--i", String(position));
            title.append(span, " ");
        });
        return title;
    };

    function openStories(startAt = 0, origin = null) {
        const list = pickEssentials();
        if (!list.length || document.querySelector(".story-viewer")) return;
        const opener = document.activeElement;
        const viewer = make("div", "story-viewer");
        viewer.setAttribute("role", "dialog");
        viewer.setAttribute("aria-modal", "true");
        viewer.setAttribute("aria-label", "L’essentiel du jour");
        const card = make("div", "story-card");
        const bars = make("div", "story-progress");
        const slides = [...list, null]; // dernière carte : « Vous êtes à jour »
        slides.forEach(() => bars.append(make("span", "story-bar")));
        bars.querySelectorAll(".story-bar").forEach((bar) => bar.append(make("i")));
        const head = make("div", "story-head");
        const brand = make("span", "story-brand");
        const logo = make("img");
        logo.src = "images/logo-blanc.png";
        logo.alt = "L’envers";
        logo.dataset.fade = "off";
        brand.append(logo, make("span", "story-brand-label", "L’essentiel"));
        const close = make("button", "story-close", "×");
        close.type = "button";
        close.setAttribute("aria-label", "Fermer");
        head.append(brand, close);
        const stage = make("div", "story-stage");
        stage.setAttribute("aria-live", "polite");
        card.append(bars, head, stage);
        viewer.append(card);
        document.body.append(viewer);
        document.documentElement.classList.add("story-open");

        // Ouverture « à la iPhone » : la carte grandit depuis le bouton touché.
        const fromRect = origin?.getBoundingClientRect?.();
        const flipFrom = () => {
            if (!fromRect || calm()) return null;
            const to = card.getBoundingClientRect();
            return [
                { transform: `translate(${fromRect.left - to.left}px, ${fromRect.top - to.top}px) scale(${fromRect.width / to.width}, ${fromRect.height / to.height})`, borderRadius: "60px", opacity: 0.4 },
                { transform: "none", borderRadius: getComputedStyle(card).borderRadius, opacity: 1 }
            ];
        };
        const openFrames = flipFrom();
        if (openFrames) {
            card.classList.add("is-flipping");
            card.style.transformOrigin = "top left";
            const animation = card.animate(openFrames, { duration: 560, easing: EASE });
            animation.finished.finally(() => { card.classList.remove("is-flipping"); card.style.transformOrigin = ""; }).catch(() => {});
        }

        let index = Math.min(startAt, slides.length - 1);
        let timer = 0;
        let startedAt = 0;
        let remaining = STORY_MS;
        let paused = false;

        const render = (direction = 0) => {
            // L'ancienne carte recule et se floute, la nouvelle arrive du côté où l'on va.
            stage.querySelectorAll(".story-slide:not(.is-out)").forEach((old) => {
                old.classList.add("is-out");
                old.style.setProperty("--dir", String(direction || 1));
                window.setTimeout(() => old.remove(), calm() ? 0 : 520);
            });
            const article = slides[index];
            bars.querySelectorAll(".story-bar").forEach((bar, position) => {
                bar.classList.toggle("is-done", position < index);
                bar.classList.remove("is-current");
                bar.querySelector("i").style.animationDuration = `${STORY_MS}ms`;
            });
            // Relance propre de la barre en cours
            const currentBar = bars.querySelectorAll(".story-bar")[index];
            void currentBar.offsetWidth;
            currentBar.classList.add("is-current");
            const slide = make("article", "story-slide is-in");
            slide.style.setProperty("--dir", String(direction));
            if (article) {
                const photo = make("img", "story-photo");
                photo.src = imageOf(article, 800);
                photo.alt = article.alt || "";
                photo.decoding = "async";
                photo.dataset.fade = "off";
                const copy = make("div", "story-copy");
                const meta = make("p", "story-meta");
                meta.append(make("span", "story-tag", article.categorie || (typeof mediaData !== "undefined" ? mediaData[article.categoryKey]?.titre : "") || "À la une"));
                const when = typeof relativeTime === "function" ? relativeTime(article.dateISO || article.date) : "";
                if (when) meta.append(make("span", "story-when", when));
                const desc = make("p", "story-desc", article.desc || "");
                const read = make("a", "story-read", "Lire l’article");
                read.href = `article.html?slug=${encodeURIComponent(article.slug)}`;
                copy.append(meta, wordTitle(article.titre), desc, read);
                slide.append(photo, make("span", "story-shade"), copy);
                const next = slides[index + 1];
                if (next) { const preload = new Image(); preload.src = imageOf(next, 800); }
            } else {
                slide.classList.add("is-end");
                const done = make("div", "story-done");
                done.append(make("span", "story-done-mark", "✓"), wordTitle("Vous êtes à jour."),
                    make("p", "story-desc", "Les sujets du jour, c’est fait. On se retrouve à 18 h pour la lettre du soir."));
                const back = make("button", "story-read", "Retour à la une");
                back.type = "button";
                back.addEventListener("click", () => shut());
                done.append(back);
                slide.append(done);
            }
            stage.append(slide);
            schedule(STORY_MS);
        };
        const schedule = (delay) => {
            window.clearTimeout(timer);
            remaining = delay;
            startedAt = performance.now();
            if (!paused) timer = window.setTimeout(() => go(1), delay);
        };
        const go = (step) => {
            const target = index + step;
            if (target < 0) { render(-1); return; }
            if (target >= slides.length) { shut(); return; }
            index = target;
            haptic(6);
            render(step);
        };
        const pause = (on) => {
            if (paused === on) return;
            paused = on;
            card.classList.toggle("is-paused", on);
            if (on) {
                window.clearTimeout(timer);
                remaining -= performance.now() - startedAt;
            } else {
                startedAt = performance.now();
                timer = window.setTimeout(() => go(1), Math.max(200, remaining));
            }
        };
        let closing = false;
        function shut(fromHistory = false) {
            if (closing) return;
            closing = true;
            window.clearTimeout(timer);
            document.removeEventListener("keydown", onKey);
            document.removeEventListener("visibilitychange", onVisibility);
            window.removeEventListener("popstate", onPop);
            const finish = () => {
                viewer.remove();
                document.documentElement.classList.remove("story-open");
                opener?.focus?.({ preventScroll: true });
            };
            // Fermeture : la carte retourne dans son bouton s'il est à l'écran, sinon elle s'efface.
            const target = origin?.isConnected ? origin.getBoundingClientRect() : null;
            const visible = target && target.bottom > 0 && target.top < innerHeight;
            viewer.classList.add("is-leaving");
            if (!calm() && visible) {
                const from = card.getBoundingClientRect();
                card.style.transformOrigin = "top left";
                card.animate([
                    { transform: card.style.transform || "none", borderRadius: getComputedStyle(card).borderRadius, opacity: 1 },
                    { transform: `translate(${target.left - from.left}px, ${target.top - from.top}px) scale(${target.width / from.width}, ${target.height / from.height})`, borderRadius: "60px", opacity: 0 }
                ], { duration: 460, easing: EASE, fill: "forwards" }).finished.then(finish, finish);
            } else {
                window.setTimeout(finish, calm() ? 0 : 280);
            }
            if (!fromHistory && history.state?.lenversStory) history.back();
        }
        const onKey = (event) => {
            if (event.key === "Escape") shut();
            else if (event.key === "ArrowRight") go(1);
            else if (event.key === "ArrowLeft") go(-1);
            else if (event.key === " ") { event.preventDefault(); pause(!paused); }
        };
        const onVisibility = () => pause(document.hidden);
        const onPop = () => shut(true);

        // Toucher à gauche : carte précédente ; ailleurs : suivante. Appui maintenu : pause (l'interface
        // s'efface pour laisser la photo). Glisser vers le bas : la carte suit le doigt, puis se ferme.
        let pressTimer = 0;
        let held = false;
        let start = null;
        card.addEventListener("pointerdown", (event) => {
            if (event.target.closest("a, button")) return;
            start = { x: event.clientX, y: event.clientY };
            held = false;
            card.classList.add("is-touching");
            pressTimer = window.setTimeout(() => { held = true; pause(true); }, 220);
        });
        card.addEventListener("pointermove", (event) => {
            if (!start) return;
            const dy = event.clientY - start.y;
            if (dy > 6) {
                window.clearTimeout(pressTimer);
                const pull = Math.min(dy, 400);
                card.classList.add("is-dragging");
                card.style.transform = `translateY(${pull * 0.65}px) scale(${1 - pull / 2200})`;
                card.style.borderRadius = `${Math.min(26 + pull / 8, 42)}px`;
                viewer.style.setProperty("--drag", String(pull / 400));
            }
        });
        const settle = () => {
            card.classList.remove("is-dragging", "is-touching");
            card.style.transform = "";
            card.style.borderRadius = "";
            viewer.style.removeProperty("--drag");
        };
        const release = (event) => {
            window.clearTimeout(pressTimer);
            if (!start) return;
            const dx = event.clientX - start.x;
            const dy = event.clientY - start.y;
            start = null;
            if (dy > 110) { shut(); return; }
            settle();
            if (held) { pause(false); return; }
            if (dy > 20) return;
            if (Math.abs(dx) > 50) { go(dx < 0 ? 1 : -1); return; }
            const box = card.getBoundingClientRect();
            go(event.clientX - box.left < box.width * 0.3 ? -1 : 1);
        };
        card.addEventListener("pointerup", release);
        card.addEventListener("pointercancel", () => { window.clearTimeout(pressTimer); start = null; settle(); if (held) pause(false); });
        viewer.addEventListener("click", (event) => { if (event.target === viewer) shut(); });
        close.addEventListener("click", () => shut());
        document.addEventListener("keydown", onKey);
        document.addEventListener("visibilitychange", onVisibility);
        try { history.pushState({ ...(history.state || {}), lenversStory: true }, ""); } catch { /* historique indisponible */ }
        window.addEventListener("popstate", onPop);

        haptic(10);
        render(0);
        close.focus({ preventScroll: true });
    }
    window.lenversStories = openStories;

    // Bouton d'entrée sur l'accueil, à côté de la pastille d'état : trois vignettes en cercle.
    const addStoryEntry = () => {
        const status = document.querySelector(".une-status");
        if (!status || document.querySelector(".essentiel-btn")) return;
        const list = pickEssentials();
        if (list.length < 3) return;
        const row = make("div", "une-row");
        status.before(row);
        row.append(status);
        const button = make("button", "essentiel-btn");
        button.type = "button";
        const faces = make("span", "essentiel-faces");
        faces.setAttribute("aria-hidden", "true");
        list.slice(0, 3).forEach((article) => {
            const face = make("img");
            face.src = imageOf(article, 400);
            face.alt = "";
            face.dataset.fade = "off";
            faces.append(face);
        });
        button.append(faces, make("span", "essentiel-label", "L’essentiel en 5 cartes"));
        button.addEventListener("click", () => openStories(0, button));
        row.append(button);
    };
    addStoryEntry();
    // Raccourci de l'appli installée (« L'essentiel ») : les cartes s'ouvrent directement.
    if (new URLSearchParams(location.search).has("essentiel")) {
        const url = new URL(location.href);
        url.searchParams.delete("essentiel");
        history.replaceState(history.state, "", url);
        window.setTimeout(() => openStories(0, document.querySelector(".essentiel-btn")), 350);
    }
    // L'accueil peut redessiner sa pastille d'état : on la remet dans la rangée, à côté du bouton.
    const homeTop = document.querySelector(".hero-section")?.parentElement;
    if (homeTop) {
        new MutationObserver(() => {
            const status = document.querySelector(".une-status");
            const row = document.querySelector(".une-row");
            if (status && row && status.parentElement !== row) row.prepend(status);
            if (!document.querySelector(".essentiel-btn")) addStoryEntry();
        }).observe(homeTop, { childList: true });
    }

    // ── 4. Appui long : aperçu d'un article ───────────────────────────────
    const CARD_LINKS = 'a[href*="article.html?slug="]';
    let suppressClick = false;

    function openPreview(link) {
        const article = findArticle(slugOf(link.href));
        if (!article || document.querySelector(".peek")) return;
        const opener = link;
        const peek = make("div", "peek");
        peek.setAttribute("role", "dialog");
        peek.setAttribute("aria-modal", "true");
        peek.setAttribute("aria-label", `Aperçu : ${article.titre}`);
        const sheet = make("div", "peek-sheet");
        const photo = make("img", "peek-photo");
        photo.src = imageOf(article, 800);
        photo.alt = article.alt || "";
        const body = make("div", "peek-body");
        const meta = make("p", "peek-meta");
        const when = typeof relativeTime === "function" ? relativeTime(article.dateISO || article.date) : "";
        meta.textContent = [article.categorie, when].filter(Boolean).join(" · ");
        if (typeof readingMinutesOf === "function") meta.textContent += ` · ${readingMinutesOf(article)} min`;
        body.append(meta, make("h2", "peek-title", article.titre), make("p", "peek-desc", article.desc || ""));
        const actions = make("div", "peek-actions");
        const read = make("a", "peek-action is-primary", "Lire");
        read.href = link.href;
        const saved = typeof savedArticles !== "undefined" && savedArticles.has?.(article.slug);
        const keep = make("button", "peek-action", saved ? "Enregistré ✓" : "Lire plus tard");
        keep.type = "button";
        keep.addEventListener("click", async () => {
            if (typeof savedArticles === "undefined") return;
            try {
                const result = await savedArticles.toggle(article.slug);
                keep.textContent = result.saved ? "Enregistré ✓" : "Lire plus tard";
                haptic(result.saved ? [10, 40, 14] : 10);
                toast(result.saved ? "Ajouté à Mes lectures." : "Retiré de Mes lectures.", "success");
            } catch {
                toast("Impossible d’enregistrer cet article pour le moment.");
            }
        });
        const share = make("button", "peek-action", "Partager");
        share.type = "button";
        share.addEventListener("click", async () => {
            const url = new URL(link.href, location.href).href;
            try {
                if (navigator.share) await navigator.share({ title: article.titre, url });
                else { await navigator.clipboard.writeText(url); toast("Lien copié.", "success"); }
            } catch { /* partage annulé */ }
        });
        actions.append(read, keep, share);
        sheet.append(photo, body, actions);
        peek.append(sheet);
        document.body.append(peek);
        document.documentElement.classList.add("peek-open");
        haptic(14);
        read.focus({ preventScroll: true });

        const shut = () => {
            if (peek.classList.contains("is-leaving")) return;
            peek.classList.add("is-leaving");
            document.removeEventListener("keydown", onKey);
            window.setTimeout(() => {
                peek.remove();
                document.documentElement.classList.remove("peek-open");
                opener.focus?.({ preventScroll: true });
            }, calm() ? 0 : 240);
        };
        const onKey = (event) => { if (event.key === "Escape") shut(); };
        document.addEventListener("keydown", onKey);
        peek.addEventListener("click", (event) => { if (event.target === peek) shut(); });
        // Glisser la feuille vers le bas : fermer
        let startY = null;
        sheet.addEventListener("touchstart", (event) => { startY = event.touches[0].clientY; }, { passive: true });
        sheet.addEventListener("touchmove", (event) => {
            if (startY === null) return;
            const dy = event.touches[0].clientY - startY;
            if (dy > 0) sheet.style.transform = `translateY(${dy}px)`;
        }, { passive: true });
        sheet.addEventListener("touchend", (event) => {
            const dy = (event.changedTouches[0]?.clientY ?? startY) - startY;
            startY = null;
            sheet.style.transform = "";
            if (dy > 80) shut();
        });
    }

    if (touchDevice) {
        let pressTimer = 0;
        let pressed = null;
        let origin = null;
        const cancel = () => {
            window.clearTimeout(pressTimer);
            pressed?.classList.remove("is-pressing");
            pressed = null;
        };
        document.addEventListener("touchstart", (event) => {
            const link = event.target.closest?.(CARD_LINKS);
            if (!link || event.touches.length > 1 || link.closest(".story-viewer, .peek")) return;
            pressed = link;
            origin = { x: event.touches[0].clientX, y: event.touches[0].clientY };
            link.classList.add("is-pressing");
            pressTimer = window.setTimeout(() => {
                const target = pressed;
                cancel();
                if (!target) return;
                suppressClick = true;
                window.setTimeout(() => { suppressClick = false; }, 800);
                openPreview(target);
            }, 450);
        }, { passive: true });
        document.addEventListener("touchmove", (event) => {
            if (!pressed || !origin) return;
            const touch = event.touches[0];
            if (Math.hypot(touch.clientX - origin.x, touch.clientY - origin.y) > 10) cancel();
        }, { passive: true });
        document.addEventListener("touchend", cancel, { passive: true });
        document.addEventListener("touchcancel", cancel, { passive: true });
        // Après l'aperçu, le relâchement du doigt ne doit ni ouvrir l'article ni refermer l'aperçu
        // (le « clic » du relâchement tombe sur le fond de l'aperçu).
        document.addEventListener("click", (event) => {
            if (suppressClick) {
                event.preventDefault();
                event.stopImmediatePropagation();
                suppressClick = false;
            }
        }, true);
        document.addEventListener("contextmenu", (event) => {
            if (event.target.closest?.(CARD_LINKS)) event.preventDefault();
        });
    }

    // ── 5. Tirer pour actualiser (téléphone, accueil et rubriques) ────────
    const page = location.pathname.split("/").pop() || "index.html";
    if (touchDevice && ["index.html", "rubrique.html", ""].includes(page) && !calm()) {
        document.documentElement.classList.add("has-ptr");
        const indicator = make("div", "ptr");
        indicator.setAttribute("aria-hidden", "true");
        const mark = make("span", "ptr-mark");
        ["is-left", "is-flip is-e", "is-flip is-r", "is-flip is-s"].forEach((name) => mark.append(make("span", `ptr-part ${name}`)));
        indicator.append(mark);
        document.body.append(indicator);
        const THRESHOLD = 74;
        let startY = null;
        let pull = 0;
        let armed = false;
        let busy = false;
        const paint = () => {
            const progress = Math.min(pull / THRESHOLD, 1);
            indicator.style.setProperty("--pull", String(Math.min(pull, 120)));
            indicator.style.setProperty("--p", progress.toFixed(3));
            indicator.classList.toggle("is-armed", progress >= 1);
        };
        document.addEventListener("touchstart", (event) => {
            if (busy || window.scrollY > 0 || event.touches.length > 1 || document.querySelector(".story-viewer, .peek, .menu-panel:not([hidden]), .search-panel:not([hidden])")) return;
            startY = event.touches[0].clientY;
            pull = 0;
            armed = false;
        }, { passive: true });
        document.addEventListener("touchmove", (event) => {
            if (startY === null) return;
            const dy = event.touches[0].clientY - startY;
            if (dy <= 0 || window.scrollY > 2) { pull = 0; paint(); indicator.classList.remove("is-pulling"); return; }
            pull = dy * 0.55;
            indicator.classList.add("is-pulling");
            if (pull >= THRESHOLD && !armed) { armed = true; haptic(10); }
            if (pull < THRESHOLD) armed = false;
            paint();
        }, { passive: true });
        document.addEventListener("touchend", () => {
            if (startY === null) return;
            startY = null;
            indicator.classList.remove("is-pulling");
            if (pull >= THRESHOLD) {
                busy = true;
                indicator.classList.add("is-loading");
                haptic([12, 50, 18]);
                try { sessionStorage.setItem("lenvers-ptr", String(Date.now())); } catch { /* stockage indisponible */ }
                window.setTimeout(() => location.reload(), 650);
            } else {
                pull = 0;
                paint();
            }
        }, { passive: true });
        // Après l'actualisation : petit message
        try {
            const at = Number(sessionStorage.getItem("lenvers-ptr") || 0);
            sessionStorage.removeItem("lenvers-ptr");
            if (at && Date.now() - at < 15000) {
                const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date());
                window.setTimeout(() => toast(`À jour · ${time}`, "success"), 400);
            }
        } catch { /* stockage indisponible */ }
    }

    // ── 6. Guide « Installer L'envers » (menu → Installer l'application) ──
    const ICON = {
        share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>',
        add: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/></svg>',
        dots: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/></svg>',
        kebab: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="19" r="1.6" fill="currentColor"/></svg>',
        screen: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M12 7v5M9.5 9.5 12 12l2.5-2.5"/></svg>',
        bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
        full: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10.5 18.5h3"/></svg>',
        offline: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h10a1 1 0 0 1 1 1V21l-6-4-6 4V4.5a1 1 0 0 1 1-1z"/><path d="m9.5 10 2 2 3.5-3.5"/></svg>'
    };
    const icon = (name) => `<span class="install-icon">${ICON[name]}</span>`;
    const GUIDES = {
        iphone: {
            label: "iPhone / iPad",
            steps: [
                `Ouvre <strong>lenvers.netlify.app</strong> dans <strong>Safari</strong> (ou Chrome).`,
                `Touche le bouton <strong>Partager</strong> ${icon("share")} en bas de l’écran. Sur iOS 26, touche d’abord ${icon("dots")} puis <strong>Partager</strong>.`,
                `Fais défiler et choisis <strong>« Sur l’écran d’accueil »</strong> ${icon("add")}.`,
                `Laisse <strong>« Ouvrir en tant qu’app web »</strong> activé, puis touche <strong>Ajouter</strong> en haut à droite.`,
                `Ouvre L’envers depuis ton écran d’accueil. Pour les alertes info : <strong>Menu → Activer les alertes</strong> (iOS 16.4 ou plus récent).`
            ]
        },
        android: {
            label: "Android",
            steps: [
                `Ouvre <strong>lenvers.netlify.app</strong> dans <strong>Chrome</strong>.`,
                `Touche le menu ${icon("kebab")} en haut à droite.`,
                `Choisis <strong>« Installer l’application »</strong> (ou « Ajouter à l’écran d’accueil », puis <strong>Installer</strong>).`,
                `L’icône L’envers apparaît avec tes autres applis. Pour les alertes info : <strong>Menu → Activer les alertes</strong>.`,
                `Sur <strong>Samsung Internet</strong> : menu ≡ → <strong>« Ajouter la page à »</strong> → <strong>« Écran d’accueil »</strong>.`
            ]
        },
        desktop: {
            label: "Ordinateur",
            steps: [
                `<strong>Chrome ou Edge</strong> : clique sur l’icône d’installation ${icon("screen")} à droite de la barre d’adresse, puis <strong>Installer</strong>.`,
                `Pas d’icône ? <strong>Chrome</strong> : menu ${icon("kebab")} → « Caster, enregistrer et partager » → <strong>« Installer la page en tant qu’application »</strong>. <strong>Edge</strong> : menu ${icon("dots")} → Applications → <strong>« Installer ce site en tant qu’application »</strong>.`,
                `<strong>Safari sur Mac</strong> (macOS Sonoma ou plus récent) : menu Fichier → <strong>« Ajouter au Dock »</strong>.`,
                `L’envers s’ouvre ensuite dans sa propre fenêtre, comme une application.`
            ]
        }
    };
    const platform = () => {
        const ua = navigator.userAgent;
        if (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "iphone";
        if (/android/i.test(ua)) return "android";
        return "desktop";
    };

    window.lenversInstallGuide = () => {
        if (document.querySelector(".install-guide")) return;
        const install = window.lenversInstall || {};
        const opener = document.activeElement;
        const peek = make("div", "peek install-guide");
        peek.setAttribute("role", "dialog");
        peek.setAttribute("aria-modal", "true");
        peek.setAttribute("aria-labelledby", "install-guide-title");
        const sheet = make("div", "peek-sheet install-sheet");
        sheet.innerHTML = `
            <button class="install-close" type="button" aria-label="Fermer">×</button>
            <div class="install-head">
                <img src="images/icons/icon-192.png" alt="" width="64" height="64">
                <div>
                    <h2 id="install-guide-title">L’envers sur ton téléphone</h2>
                    <p>Gratuit, sans passer par un store, en 30 secondes.</p>
                </div>
            </div>
            <ul class="install-perks">
                <li>${icon("full")}<span>Plein écran,<br>comme une appli</span></li>
                <li>${icon("bell")}<span>Alertes info<br>en notification</span></li>
                <li>${icon("offline")}<span>Lecture<br>hors ligne</span></li>
            </ul>
            <div class="install-now" hidden>
                <button class="install-now-btn" type="button">Installer L’envers maintenant</button>
            </div>
            <div class="install-tabs" role="tablist" aria-label="Appareil"></div>
            <ol class="install-steps" aria-live="polite"></ol>
            <p class="install-note">Déjà installé ? Ouvre simplement l’icône L’envers sur ton écran d’accueil.</p>`;
        peek.append(sheet);
        document.body.append(peek);
        document.documentElement.classList.add("peek-open");
        haptic(10);

        const tabs = sheet.querySelector(".install-tabs");
        const steps = sheet.querySelector(".install-steps");
        const show = (key) => {
            tabs.querySelectorAll("button").forEach((tab) => tab.setAttribute("aria-selected", String(tab.dataset.key === key)));
            steps.innerHTML = GUIDES[key].steps.map((step) => `<li>${step}</li>`).join("");
        };
        Object.entries(GUIDES).forEach(([key, guide]) => {
            const tab = make("button", "install-tab", guide.label);
            tab.type = "button";
            tab.dataset.key = key;
            tab.setAttribute("role", "tab");
            tab.addEventListener("click", () => { haptic(6); show(key); });
            tabs.append(tab);
        });
        show(platform());

        if (install.installed?.()) {
            sheet.querySelector(".install-note").textContent = "✓ L’envers est déjà installé sur cet appareil.";
            sheet.querySelector(".install-note").classList.add("is-done");
        }
        // Installation directe proposée par le navigateur (Chrome, Edge, Android) : un seul bouton.
        if (install.canPrompt?.()) {
            const now = sheet.querySelector(".install-now");
            now.hidden = false;
            now.querySelector("button").addEventListener("click", async () => {
                try {
                    const accepted = await install.prompt();
                    if (accepted) { toast("L’envers est installé !", "success"); shut(); }
                } catch { /* fenêtre refusée : les étapes restent affichées */ }
            });
        }

        const shut = () => {
            if (peek.classList.contains("is-leaving")) return;
            peek.classList.add("is-leaving");
            document.removeEventListener("keydown", onKey);
            window.setTimeout(() => {
                peek.remove();
                document.documentElement.classList.remove("peek-open");
                opener?.focus?.({ preventScroll: true });
            }, calm() ? 0 : 240);
        };
        const onKey = (event) => { if (event.key === "Escape") shut(); };
        document.addEventListener("keydown", onKey);
        peek.addEventListener("click", (event) => { if (event.target === peek) shut(); });
        sheet.querySelector(".install-close").addEventListener("click", shut);
        sheet.querySelector(".install-close").focus({ preventScroll: true });
    };
    // Lien direct vers le guide (à partager) : …?installer=1
    if (new URLSearchParams(location.search).has("installer")) window.setTimeout(() => window.lenversInstallGuide(), 300);

    // ── 7. Mode hors ligne ────────────────────────────────────────────────
    // Les articles enregistrés (« Mes lectures ») sont copiés en entier (page + photo) dans le cache
    // « lenvers-saved » du service worker : lisibles sans réseau, même jamais ouverts sur cet appareil.
    const SAVED_CACHE = "lenvers-saved";
    const hasCaches = "caches" in window;
    const articlePath = (slug) => `/legacy/article.html?slug=${encodeURIComponent(slug)}`;
    const sameOrigin = (url) => { try { return new URL(url, location.href).origin === location.origin; } catch { return false; } };

    async function keepOffline(slug) {
        if (!hasCaches || !navigator.onLine || !slug) return false;
        const article = findArticle(slug);
        const urls = [articlePath(slug)];
        if (article) urls.push(imageOf(article, 1600), imageOf(article, 800));
        const cache = await caches.open(SAVED_CACHE);
        const results = await Promise.all(urls.filter(sameOrigin).map((url) => cache.add(url).then(() => true, () => false)));
        return results[0];
    }
    async function dropOffline(slug) {
        if (!hasCaches || !slug) return;
        const cache = await caches.open(SAVED_CACHE);
        const keys = await cache.keys();
        const encoded = encodeURIComponent(slug);
        await Promise.all(keys.filter((key) => key.url.includes(`slug=${encoded}`) || key.url.includes(`/api/img/${encoded}/`))
            .map((key) => cache.delete(key)));
    }
    async function offlineSlugs() {
        if (!hasCaches) return new Set();
        const slugs = new Set();
        for (const name of await caches.keys()) {
            const keys = await (await caches.open(name)).keys();
            keys.forEach((key) => {
                const url = new URL(key.url);
                if (url.pathname.endsWith("/article.html") && url.searchParams.get("slug")) slugs.add(url.searchParams.get("slug"));
            });
        }
        return slugs;
    }
    window.lenversOffline = { keep: keepOffline, drop: dropOffline, slugs: offlineSlugs };

    window.addEventListener("lenvers:favorites-changed", (event) => {
        const { slug, saved } = event.detail || {};
        (saved ? keepOffline(slug).then((ok) => { if (ok) toast("Disponible hors ligne ✓", "success"); }) : dropOffline(slug)).catch(() => {});
    });

    // Rattrapage discret : les lectures déjà enregistrées avant cette version sont téléchargées une fois.
    if (hasCaches && typeof savedArticles !== "undefined") {
        const sync = async () => {
            const have = await offlineSlugs();
            for (const slug of savedArticles.list()) {
                if (!navigator.onLine) return;
                if (!have.has(slug)) await keepOffline(slug).catch(() => {});
            }
        };
        const later = window.requestIdleCallback || ((fn) => window.setTimeout(fn, 2500));
        window.addEventListener("load", () => later(() => sync().catch(() => {})), { once: true });
    }

    // Pastille « Hors ligne » quand la connexion tombe, message au retour.
    const paintConnection = (event) => {
        let pill = document.querySelector(".offline-pill");
        if (!navigator.onLine) {
            if (!pill) {
                pill = make("div", "offline-pill");
                pill.setAttribute("role", "status");
                pill.innerHTML = '<span class="offline-dot" aria-hidden="true"></span><span>Hors ligne · tes articles enregistrés et déjà lus restent disponibles</span>';
                document.body.append(pill);
                haptic(12);
            }
        } else if (pill) {
            pill.remove();
            if (event) toast("De retour en ligne", "success");
        }
    };
    window.addEventListener("offline", paintConnection);
    window.addEventListener("online", paintConnection);
    if (!navigator.onLine) paintConnection();

    // « Mes lectures » : badge « Disponible hors ligne » sur les articles déjà téléchargés.
    const savedList = document.getElementById("saved-articles");
    if (savedList && hasCaches) {
        const badge = async () => {
            const have = await offlineSlugs();
            savedList.querySelectorAll('a[href*="article.html?slug="]').forEach((link) => {
                const card = link.closest(".home-article-card") || link;
                const ready = have.has(slugOf(link.href));
                let tag = card.querySelector(".offline-badge");
                if (ready && !tag) {
                    tag = make("span", "offline-badge", "Disponible hors ligne");
                    card.querySelector(".home-article-meta, .home-article-copy")?.append(tag);
                } else if (!ready) {
                    tag?.remove();
                }
            });
        };
        new MutationObserver(() => badge().catch(() => {})).observe(savedList, { childList: true });
        window.addEventListener("lenvers:favorites-changed", () => window.setTimeout(() => badge().catch(() => {}), 1200));
        badge().catch(() => {});
    }

    // Page « hors ligne » : la liste de tout ce qui se lit sans réseau (titres lus dans les pages en cache).
    if (document.body.classList.contains("offline-page") && hasCaches) {
        (async () => {
            const found = new Map();
            for (const name of await caches.keys()) {
                const cache = await caches.open(name);
                for (const key of await cache.keys()) {
                    const url = new URL(key.url);
                    const slug = url.searchParams.get("slug");
                    if (!url.pathname.endsWith("/article.html") || !slug || found.has(slug)) continue;
                    const html = await (await cache.match(key))?.text().catch(() => "");
                    const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1]?.replace(/\s+[—-]\s+L’envers\s*$/, "").trim();
                    if (title) found.set(slug, { title, saved: name === SAVED_CACHE });
                }
            }
            if (!found.size) return;
            const section = make("section", "offline-list");
            section.append(make("h2", "", "À lire sans réseau"));
            const list = make("ul");
            [...found.entries()].sort((a, b) => Number(b[1].saved) - Number(a[1].saved)).forEach(([slug, info]) => {
                const item = make("li");
                const link = make("a", "", info.title);
                link.href = articlePath(slug);
                item.append(link);
                if (info.saved) item.append(make("span", "offline-badge", "Enregistré"));
                list.append(item);
            });
            section.append(list);
            document.querySelector(".offline-card")?.append(section);
        })().catch(() => {});
    }
})();
