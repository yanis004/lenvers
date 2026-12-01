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
        const words = (article.sections || []).flatMap((section) => section.paragraphes || []).join(" ").split(/\s+/).filter(Boolean).length;
        if (words) meta.textContent += ` · ${Math.max(1, Math.ceil(words / 220))} min`;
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
})();
