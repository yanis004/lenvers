// Outils de lecture de la page article :
// écouter l'article, taille du texte, reprise de lecture, bloc de fin (partage, article suivant,
// lettre du soir, signaler une erreur) et glissement vers l'article suivant sur mobile.
(() => {
    const CONTACT_EMAIL = "lenvers.redaction@gmail.com";
    const SIZE_KEY = "lenvers-text-size";
    const POSITION_KEY = "lenvers-reading-positions";
    const SIZES = [0.94, 1, 1.08, 1.17, 1.28];

    const store = {
        get(key, fallback) {
            try {
                const raw = window.localStorage.getItem(key);
                return raw === null ? fallback : JSON.parse(raw);
            } catch {
                return fallback;
            }
        },
        set(key, value) {
            try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* stockage indisponible */ }
        }
    };

    const el = (tag, props = {}, children = []) => {
        const node = document.createElement(tag);
        Object.entries(props).forEach(([key, value]) => {
            if (key === "className") node.className = value;
            else if (key === "text") node.textContent = value;
            else if (key.startsWith("aria") || key.startsWith("data") || key === "role" || key === "for") {
                node.setAttribute(key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), value);
            } else node[key] = value;
        });
        node.append(...children);
        return node;
    };

    const icon = (path) => {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("aria-hidden", "true");
        svg.innerHTML = path;
        return svg;
    };
    const ICONS = {
        play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
        pause: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/>',
        stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="1.5" fill="currentColor"/>',
        share: '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
        link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
        arrow: '<path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
        flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
    };

    ICONS.story = '<rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="17.3" cy="6.7" r="1.1" fill="currentColor"/>';

    // ── Image de story Instagram (1080 × 1920) ──
    const loadImage = (src, cors) => new Promise((resolve, reject) => {
        const image = new Image();
        if (cors) image.crossOrigin = "anonymous";
        image.decoding = "async";
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Image introuvable : ${src}`));
        image.src = src;
    });

    const wrapLines = (context, text, maxWidth) => {
        const words = String(text || "").split(/\s+/).filter(Boolean);
        const lines = [];
        let line = "";
        words.forEach((word) => {
            const attempt = line ? `${line} ${word}` : word;
            if (context.measureText(attempt).width > maxWidth && line) {
                lines.push(line);
                line = word;
            } else {
                line = attempt;
            }
        });
        if (line) lines.push(line);
        return lines;
    };

    const roundRect = (context, x, y, width, height, radius) => {
        context.beginPath();
        context.moveTo(x + radius, y);
        context.arcTo(x + width, y, x + width, y + height, radius);
        context.arcTo(x + width, y + height, x, y + height, radius);
        context.arcTo(x, y + height, x, y, radius);
        context.arcTo(x, y, x + width, y, radius);
        context.closePath();
    };

    // Visuel façon médias sociaux (Brut, Konbini…) : photo plein cadre, logo discret en haut à gauche,
    // titre en bandeaux blancs, et rien d'autre. Formats : « post » 1080 × 1350 (fil) ou « story » 1080 × 1920.
    async function buildSocialImage(article, format = "story") {
        const isStory = format === "story";
        const W = 1080;
        const H = isStory ? 1920 : 1350;
        const canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = H;
        const context = canvas.getContext("2d");
        const display = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim() || "sans-serif";
        const body = getComputedStyle(document.documentElement).getPropertyValue("--font-body").trim() || "sans-serif";
        await Promise.all([
            document.fonts?.load(`700 90px ${display}`),
            document.fonts?.load(`700 40px ${body}`)
        ].filter(Boolean)).catch(() => {});

        // Fond : la photo de l'article en plein cadre (sinon un dégradé bordeaux).
        context.fillStyle = "#551a20";
        context.fillRect(0, 0, W, H);
        let photo = null;
        if (article.image) {
            // Version allégée servie par le site lui-même (même origine) : utilisable dans l'image de la story
            // même quand le site d'origine de la photo en interdit la réutilisation.
            const source = (typeof articleImageUrl === "function" && articleImageUrl(article, 1600)) || article.image;
            try {
                photo = await loadImage(source, true);
            } catch {
                photo = null; // photo indisponible : fond uni
            }
        }
        if (photo) {
            const scale = Math.max(W / photo.naturalWidth, H / photo.naturalHeight);
            const width = photo.naturalWidth * scale;
            const height = photo.naturalHeight * scale;
            context.drawImage(photo, (W - width) / 2, (H - height) / 2, width, height);
        } else {
            const gradient = context.createLinearGradient(0, 0, W, H);
            gradient.addColorStop(0, "#8d3a40");
            gradient.addColorStop(1, "#2a0d10");
            context.fillStyle = gradient;
            context.fillRect(0, 0, W, H);
        }
        // Voiles légers : en haut pour le logo, en bas pour asseoir le titre. La photo reste la vedette.
        const top = context.createLinearGradient(0, 0, 0, H * 0.22);
        top.addColorStop(0, "rgba(0, 0, 0, 0.42)");
        top.addColorStop(1, "rgba(0, 0, 0, 0)");
        context.fillStyle = top;
        context.fillRect(0, 0, W, H * 0.22);
        const bottom = context.createLinearGradient(0, H * 0.5, 0, H);
        bottom.addColorStop(0, "rgba(0, 0, 0, 0)");
        bottom.addColorStop(1, "rgba(0, 0, 0, 0.5)");
        context.fillStyle = bottom;
        context.fillRect(0, H * 0.5, W, H * 0.5);

        // Zones masquées par Instagram : nom du compte en haut des stories, barre « Envoyer un message » en bas.
        const safeTop = isStory ? 230 : 64;
        const safeBottom = isStory ? 330 : 84;
        const margin = 64;

        // Logo blanc, discret, en haut à gauche (comme la signature des médias sociaux).
        try {
            const logo = await loadImage(new URL("images/logo.png", window.location.href).href, false);
            const logoWidth = 260;
            const logoHeight = logoWidth * (logo.naturalHeight / logo.naturalWidth);
            const tinted = document.createElement("canvas");
            tinted.width = logoWidth;
            tinted.height = logoHeight;
            const tint = tinted.getContext("2d");
            tint.drawImage(logo, 0, 0, logoWidth, logoHeight);
            tint.globalCompositeOperation = "source-in";
            tint.fillStyle = "#ffffff";
            tint.fillRect(0, 0, logoWidth, logoHeight);
            context.shadowColor = "rgba(0, 0, 0, 0.35)";
            context.shadowBlur = 18;
            context.drawImage(tinted, margin, safeTop);
            context.shadowBlur = 0;
        } catch {
            context.fillStyle = "#ffffff";
            context.font = `700 64px ${display}`;
            context.textAlign = "left";
            context.textBaseline = "top";
            context.fillText("L’ENVERS", margin, safeTop);
        }

        // Titre en bandeaux blancs, texte noir, centré : la taille baisse jusqu'à tenir en 5 lignes.
        const maxWidth = W - margin * 2 - 56;
        let size = isStory ? 100 : 92;
        let lines;
        for (;;) {
            context.font = `700 ${size}px ${display}`;
            lines = wrapLines(context, article.titre, maxWidth);
            if (lines.length <= 5 || size <= 58) break;
            size -= 4;
        }
        if (lines.length > 5) {
            lines = lines.slice(0, 5);
            lines[4] = `${lines[4].replace(/[\s,.;:]+\S*$/, "")}…`;
        }
        const capHeight = context.measureText("H").actualBoundingBoxAscent || size * 0.72;
        const boxHeight = Math.round(size * 1.2);
        const padX = Math.round(size * 0.28);

        // Petite mention sous le titre (comme « 1933 - 2026 » chez Brut) : la rubrique.
        const kicker = String(article.categorie || "").trim();
        const kickerSize = isStory ? 40 : 36;
        const kickerSpace = kicker ? kickerSize + 40 : 0;
        // Appel à lire. Une image Instagram n'est jamais cliquable : en story, la place sous le texte
        // accueille le sticker « Lien » (lui cliquable) ; en post, l'adresse du site est écrite.
        const ctaSize = isStory ? 38 : 34;
        const hostSize = isStory ? 30 : 28;
        const stickerSpace = isStory ? 170 : 0;
        const ctaSpace = 40 + ctaSize + 14 + hostSize + stickerSpace;
        const blockHeight = lines.length * boxHeight;
        const titleTop = H - safeBottom - ctaSpace - kickerSpace - blockHeight - (isStory ? 20 : 10);

        context.textAlign = "center";
        context.textBaseline = "alphabetic";
        lines.forEach((line, index) => {
            const width = context.measureText(line).width + padX * 2;
            const y = titleTop + index * boxHeight;
            context.fillStyle = "#ffffff";
            // Un pixel de recouvrement : pas de liseré entre deux bandeaux.
            context.fillRect(Math.round((W - width) / 2), Math.round(y), Math.round(width), boxHeight + 1);
            context.fillStyle = "#0b0b0b";
            context.fillText(line, W / 2, y + boxHeight / 2 + capHeight / 2);
        });

        if (kicker) {
            context.font = `700 ${kickerSize}px ${body}`;
            context.fillStyle = "#ffffff";
            context.shadowColor = "rgba(0, 0, 0, 0.5)";
            context.shadowBlur = 14;
            context.textBaseline = "top";
            context.fillText(kicker, W / 2, titleTop + blockHeight + 28);
            context.shadowBlur = 0;
        }

        // « Lire l'article sur le site de L'envers » + adresse du site (ou flèche vers le sticker en story).
        const ctaTop = titleTop + blockHeight + kickerSpace + 40;
        context.textAlign = "center";
        context.textBaseline = "top";
        context.shadowColor = "rgba(0, 0, 0, 0.55)";
        context.shadowBlur = 16;
        context.fillStyle = "#ffffff";
        context.font = `700 ${ctaSize}px ${body}`;
        context.fillText("Lire l’article sur le site de L’envers", W / 2, ctaTop);
        context.font = isStory ? `700 56px ${body}` : `600 ${hostSize}px ${body}`;
        context.fillStyle = isStory ? "#ffffff" : "rgba(255, 255, 255, 0.82)";
        context.fillText(isStory ? "↓" : window.location.host, W / 2, ctaTop + ctaSize + 14);
        context.shadowBlur = 0;

        const blob = await new Promise((resolve, reject) => {
            try {
                canvas.toBlob((result) => (result ? resolve(result) : reject(new Error("Image vide."))), "image/png");
            } catch (error) {
                reject(error);
            }
        });
        const name = `lenvers-${String(article.slug || "article").slice(0, 60)}-${isStory ? "story" : "post"}.png`;
        return new File([blob], name, { type: "image/png" });
    }

    ICONS.book = '<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v16H5.5A1.5 1.5 0 0 0 4 20.5zM4 20.5A1.5 1.5 0 0 0 5.5 22H20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
    ICONS.listen = '<path d="M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
    ICONS.size = '<path d="M3 19 8 6l5 13M5 14.5h6M14 19l3.5-8.5L21 19M15.2 16h4.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
    ICONS.save = '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';

    // Vibration légère au toucher (téléphones compatibles ; sans effet sur iPhone et ordinateur).
    const haptic = (pattern = 12) => window.lenversHaptic?.(pattern);

    function setup(article) {
        const body = document.getElementById("article-content");
        const byline = document.querySelector(".article-byline");
        if (!body || !byline || document.querySelector(".reading-tools")) return;
        const next = window.currentArticleNext || null;

        // ── Taille du texte ──
        let sizeIndex = Math.min(SIZES.length - 1, Math.max(0, Number(store.get(SIZE_KEY, 1)) || 1));
        const applySize = () => {
            document.documentElement.style.setProperty("--article-text-scale", String(SIZES[sizeIndex]));
            smaller.disabled = sizeIndex === 0;
            bigger.disabled = sizeIndex === SIZES.length - 1;
            store.set(SIZE_KEY, sizeIndex);
        };
        const smaller = el("button", { type: "button", className: "reading-tool reading-size", text: "A−", ariaLabel: "Réduire la taille du texte" });
        const bigger = el("button", { type: "button", className: "reading-tool reading-size is-big", text: "A+", ariaLabel: "Agrandir la taille du texte" });
        smaller.addEventListener("click", () => { sizeIndex -= 1; applySize(); });
        bigger.addEventListener("click", () => { sizeIndex += 1; applySize(); });

        // ── Écouter l'article (synthèse vocale du navigateur + mini-lecteur) ──
        const tools = el("div", { className: "reading-tools", role: "group", ariaLabel: "Outils de lecture" });
        const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
        if (synth) {
            const listen = el("button", { type: "button", className: "reading-tool reading-listen", ariaPressed: "false" });
            const listenLabel = el("span", { text: "Écouter" });
            const stop = el("button", { type: "button", className: "reading-tool reading-stop", ariaLabel: "Arrêter la lecture audio", hidden: true }, [icon(ICONS.stop)]);
            listen.append(icon(ICONS.play), listenLabel);

            // Un morceau = un paragraphe ou un intertitre, lié à son nœud du document (pour le surligner).
            const buildChunks = () => {
                const list = [];
                if (article.titre) list.push({ text: article.titre, node: document.getElementById("article-title") });
                if (article.desc) list.push({ text: article.desc, node: document.getElementById("article-deck") });
                body.querySelectorAll("h2, h3, p:not(.article-source)").forEach((node) => {
                    const text = (node.textContent || "").trim();
                    if (text) list.push({ text, node });
                });
                return list;
            };
            const pickVoice = () => {
                const voices = synth.getVoices().filter((voice) => /^fr(-|_|$)/i.test(voice.lang));
                return voices.find((voice) => /fr-FR/i.test(voice.lang) && /natural|google|premium|enhanced|amélie|thomas/i.test(voice.name))
                    || voices.find((voice) => /fr-FR/i.test(voice.lang)) || voices[0] || null;
            };

            // Mini-lecteur discret, en bas de l'écran pendant l'écoute.
            const player = el("div", { className: "voice-player", role: "region", ariaLabel: "Lecture audio de l’article", hidden: true });
            const vpTitle = el("span", { className: "vp-title", text: "Lecture à voix haute" });
            const vpClose = el("button", { type: "button", className: "vp-close", ariaLabel: "Arrêter l’écoute" }, [icon('<path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>')]);
            const vpHead = el("div", { className: "vp-head" }, [vpTitle, vpClose]);
            const vpTrack = el("div", { className: "vp-track" }, [el("span", { className: "vp-fill" })]);
            const vpTime = el("span", { className: "vp-time", text: "0 / 0" });
            const vpPrev = el("button", { type: "button", className: "vp-step vp-prev", ariaLabel: "Paragraphe précédent" }, [icon('<path d="M15 6l-6 6 6 6M9 6v12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>')]);
            const vpNext = el("button", { type: "button", className: "vp-step vp-next", ariaLabel: "Paragraphe suivant" }, [icon('<path d="M9 6l6 6-6 6M15 6v12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>')]);
            const vpPlay = el("button", { type: "button", className: "vp-play", ariaLabel: "Pause" });
            const vpRate = el("button", { type: "button", className: "vp-rate", ariaLabel: "Changer la vitesse", text: "×1" });
            const vpCtrl = el("div", { className: "vp-ctrl" }, [vpPrev, vpPlay, vpNext, vpRate]);
            const vpBar = el("div", { className: "vp-bar" }, [vpTrack, vpTime]);
            player.append(vpHead, vpBar, vpCtrl);
            document.body.append(player);

            const RATES = [1, 1.25, 1.5, 0.9];
            let rateIndex = 0;
            let chunks = [];
            let index = 0;
            let state = "idle";
            let highlighted = null;

            const setPlayIcon = () => {
                vpPlay.innerHTML = "";
                vpPlay.append(icon(state === "playing" ? ICONS.pause : ICONS.play));
                vpPlay.setAttribute("aria-label", state === "playing" ? "Pause" : "Lire");
            };
            const setState = (nextState) => {
                state = nextState;
                listen.querySelector("svg").innerHTML = state === "playing" ? ICONS.pause : ICONS.play;
                listenLabel.textContent = state === "playing" ? "Pause" : state === "paused" ? "Reprendre" : "Écouter";
                listen.setAttribute("aria-pressed", String(state === "playing"));
                stop.hidden = state === "idle";
                player.hidden = state === "idle";
                player.classList.toggle("is-playing", state === "playing");
                document.documentElement.classList.toggle("has-voice-player", state !== "idle");
                setPlayIcon();
            };
            const highlight = (node) => {
                if (highlighted) highlighted.classList.remove("is-vp-cue");
                highlighted = node || null;
                if (node) node.classList.add("is-vp-cue");
            };
            const refreshProgress = () => {
                const ratio = chunks.length ? (index + (state === "playing" ? 0.5 : 0)) / chunks.length : 0;
                player.style.setProperty("--vp-progress", `${Math.min(100, Math.max(0, ratio * 100))}%`);
                vpTime.textContent = `${Math.min(index + 1, chunks.length || 1)} / ${chunks.length || 1}`;
            };
            const speakFrom = (start) => {
                synth.cancel();
                if (!chunks.length) chunks = buildChunks();
                index = Math.max(0, Math.min(start, chunks.length - 1));
                const voice = pickVoice();
                const rate = RATES[rateIndex];
                chunks.slice(index).forEach((chunk, offset) => {
                    const utterance = new SpeechSynthesisUtterance(chunk.text);
                    utterance.lang = "fr-FR";
                    if (voice) utterance.voice = voice;
                    utterance.rate = rate;
                    utterance.addEventListener("start", () => {
                        index = start + offset;
                        highlight(chunk.node);
                        refreshProgress();
                    });
                    if (offset === chunks.length - start - 1) {
                        utterance.addEventListener("end", () => { highlight(null); setState("idle"); refreshProgress(); });
                    }
                    utterance.addEventListener("error", (event) => {
                        if (event.error !== "interrupted" && event.error !== "canceled") { highlight(null); setState("idle"); }
                    });
                    synth.speak(utterance);
                });
                setState("playing");
                refreshProgress();
            };
            const toggle = () => {
                if (state === "idle") speakFrom(0);
                else if (state === "playing") { synth.pause(); setState("paused"); }
                else { synth.resume(); setState("playing"); }
            };
            listen.addEventListener("click", toggle);
            vpPlay.addEventListener("click", toggle);
            stop.addEventListener("click", () => { synth.cancel(); highlight(null); setState("idle"); });
            vpClose.addEventListener("click", () => { synth.cancel(); highlight(null); setState("idle"); });
            vpPrev.addEventListener("click", () => { if (chunks.length) speakFrom(Math.max(0, index - 1)); });
            vpNext.addEventListener("click", () => { if (chunks.length && index + 1 < chunks.length) speakFrom(index + 1); });
            vpRate.addEventListener("click", () => {
                rateIndex = (rateIndex + 1) % RATES.length;
                vpRate.textContent = `×${RATES[rateIndex]}`;
                if (state !== "idle") speakFrom(index);
            });
            window.addEventListener("pagehide", () => synth.cancel());
            tools.append(listen, stop);
        }
        tools.append(el("span", { className: "reading-tools-sep", ariaHidden: "true" }), smaller, bigger);
        byline.after(tools);
        applySize();

        // ── Reprendre la lecture ──
        const slug = article.slug;
        const positions = store.get(POSITION_KEY, {});
        const saved = positions && typeof positions === "object" ? positions[slug] : null;
        const progressRatio = () => {
            const top = body.getBoundingClientRect().top + window.scrollY;
            return (window.scrollY + window.innerHeight * 0.3 - top) / Math.max(1, body.offsetHeight);
        };
        let saveTimer = 0;
        window.addEventListener("scroll", () => {
            window.clearTimeout(saveTimer);
            saveTimer = window.setTimeout(() => {
                const ratio = progressRatio();
                const all = store.get(POSITION_KEY, {}) || {};
                if (ratio > 0.08 && ratio < 0.92) all[slug] = { ratio: Math.round(ratio * 1000) / 1000, at: Date.now() };
                else delete all[slug];
                // On garde les 30 dernières lectures.
                const kept = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 30);
                store.set(POSITION_KEY, Object.fromEntries(kept));
            }, 400);
        }, { passive: true });

        // Arrivée par la pastille « Reprendre » de l'accueil : on va directement là où l'on s'était arrêté.
        let resumeNow = false;
        try {
            resumeNow = sessionStorage.getItem("lenvers-resume-go") === slug;
            sessionStorage.removeItem("lenvers-resume-go");
        } catch { /* stockage indisponible */ }
        if (saved && resumeNow && saved.ratio > 0.08) {
            window.setTimeout(() => {
                const top = body.getBoundingClientRect().top + window.scrollY;
                const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                window.scrollTo({ top: top + saved.ratio * body.offsetHeight - window.innerHeight * 0.3, behavior: calm ? "auto" : "smooth" });
            }, 450);
        } else if (saved && saved.ratio > 0.08 && window.scrollY < 80 && !window.location.hash) {
            const resume = el("div", { className: "reading-resume", role: "status" });
            const go = el("button", { type: "button", className: "reading-resume-go", text: "Reprendre la lecture" });
            const close = el("button", { type: "button", className: "reading-resume-close", ariaLabel: "Ignorer", text: "×" });
            resume.append(el("span", { text: `Vous en étiez à ${Math.round(saved.ratio * 100)} %` }), go, close);
            const dismiss = () => {
                resume.classList.remove("is-visible");
                window.setTimeout(() => resume.remove(), 300);
            };
            go.addEventListener("click", () => {
                const top = body.getBoundingClientRect().top + window.scrollY;
                window.scrollTo({ top: top + saved.ratio * body.offsetHeight - window.innerHeight * 0.3, behavior: "smooth" });
                dismiss();
            });
            close.addEventListener("click", dismiss);
            document.body.append(resume);
            requestAnimationFrame(() => resume.classList.add("is-visible"));
            window.setTimeout(dismiss, 12000);
        }

        // ── Bloc de fin d'article ──
        const url = new URL(`article.html?slug=${encodeURIComponent(slug)}`, window.location.href).href;
        const end = el("section", { className: "article-end", ariaLabel: "Fin de l’article" });

        const share = el("div", { className: "article-end-share" });
        share.append(el("p", { className: "article-end-label", text: "Partager cet article" }));
        const shareRow = el("div", { className: "article-end-buttons" });
        const shareText = `${article.titre} — L’envers`;
        if (navigator.share) {
            const native = el("button", { type: "button", className: "end-btn" }, [icon(ICONS.share), "Partager"]);
            native.addEventListener("click", () => navigator.share({ title: shareText, url }).catch(() => {}));
            shareRow.append(native);
        }
        shareRow.append(
            el("a", { className: "end-btn", href: `https://wa.me/?text=${encodeURIComponent(`${shareText} ${url}`)}`, target: "_blank", rel: "noopener noreferrer", text: "WhatsApp" }),
            el("a", { className: "end-btn", href: `https://x.com/intent/post?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(url)}`, target: "_blank", rel: "noopener noreferrer", text: "X" })
        );
        const copy = el("button", { type: "button", className: "end-btn" }, [icon(ICONS.link), el("span", { text: "Copier le lien" })]);
        copy.addEventListener("click", async () => {
            const label = copy.querySelector("span");
            try {
                await navigator.clipboard.writeText(url);
                label.textContent = "Lien copié";
            } catch {
                label.textContent = "Copie impossible";
            }
            window.setTimeout(() => { label.textContent = "Copier le lien"; }, 2200);
        });
        shareRow.append(copy);

        // Instagram : visuel façon Brut / Konbini, en post (4:5, fil) ou en story (9:16), préparé à l'avance
        // pour que le menu de partage du téléphone s'ouvre dès le toucher (Safari l'exige).
        const SOCIAL = {
            post: {
                text: "Post Instagram",
                // Légende prête à coller (les liens d'une légende ne sont pas cliquables sur Instagram,
                // d'où l'adresse aussi écrite sur l'image).
                clipboard: `${article.titre}\n\nLire l’article sur le site de L’envers : ${url}`,
                shared: "Légende copiée : colle-la sous ta publication. L’adresse du site est aussi sur l’image.",
                sharedNoLink: "Image prête : ajoute le lien de l’article dans ta légende.",
                downloaded: "Image du post téléchargée, légende copiée : publie-la depuis ton téléphone."
            },
            story: {
                text: "Story Instagram",
                clipboard: url,
                shared: "Lien copié : ajoute le sticker « Lien » sous la flèche, avec le texte « Lire l’article ».",
                sharedNoLink: "Ajoute le lien de l’article avec le sticker « Lien », sous la flèche.",
                downloaded: "Story téléchargée, lien copié : publie-la depuis ton téléphone, avec le sticker « Lien » sous la flèche."
            }
        };
        const socialButtons = Object.entries(SOCIAL).map(([format, copyText]) => {
            const button = el("button", { type: "button", className: `end-btn is-social is-${format}` }, [icon(ICONS.story), el("span", { text: copyText.text })]);
            let ready = null;
            let pending = null;
            const prepare = () => {
                if (!pending) {
                    pending = buildSocialImage(article, format)
                        .then((file) => { ready = file; return file; })
                        .catch((error) => {
                            console.error(`Image Instagram (${format}) impossible.`, error);
                            pending = null;
                            return null;
                        });
                }
                return pending;
            };
            button.addEventListener("pointerenter", prepare, { once: true });
            button.addEventListener("click", async () => {
                const label = button.querySelector("span");
                // Le lien part dans le presse-papiers (sticker « Lien » en story, légende en post).
                const linkCopied = navigator.clipboard?.writeText(copyText.clipboard).then(() => true, () => false) || Promise.resolve(false);
                const file = ready || await prepare();
                if (!file) {
                    window.lenversToast?.("Impossible de préparer l’image pour le moment. Réessaie dans un instant.", "error");
                    return;
                }
                // Menu de partage seulement sur téléphone/tablette (Instagram n'existe pas sur ordinateur).
                const canShareFile = window.matchMedia("(pointer: coarse)").matches
                    && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
                if (canShareFile) {
                    try {
                        await navigator.share({ files: [file], title: article.titre });
                        window.lenversToast?.((await linkCopied) ? copyText.shared : copyText.sharedNoLink, "success");
                    } catch (error) {
                        if (error?.name !== "AbortError") window.lenversToast?.("Partage impossible sur cet appareil.", "error");
                    }
                    return;
                }
                // Ordinateur : l'image est téléchargée, à publier ensuite depuis le téléphone.
                const download = document.createElement("a");
                download.href = URL.createObjectURL(file);
                download.download = file.name;
                document.body.append(download);
                download.click();
                download.remove();
                window.setTimeout(() => URL.revokeObjectURL(download.href), 4000);
                label.textContent = "Image téléchargée";
                window.setTimeout(() => { label.textContent = copyText.text; }, 2600);
                window.lenversToast?.(copyText.downloaded, "success");
            });
            return { button, prepare };
        });
        // Préparées quand le bloc de partage approche de l'écran (ou au survol).
        if ("IntersectionObserver" in window) {
            const socialObserver = new IntersectionObserver((entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    socialObserver.disconnect();
                    socialButtons.forEach(({ prepare }) => prepare());
                }
            }, { rootMargin: "600px 0px" });
            socialObserver.observe(share);
        }
        shareRow.append(...socialButtons.map(({ button }) => button));
        share.append(shareRow);
        // ── Réactions : « Cet article vous a… » 😮 👏 😡 🤔 (compteurs anonymes, choix gardé sur l'appareil) ──
        const REACTIONS = [["wow", "😮", "Étonné"], ["bravo", "👏", "Bravo"], ["colere", "😡", "Révolté"], ["question", "🤔", "Perplexe"]];
        const REACTED_KEY = "lenvers-reactions";
        const readReacted = () => { try { return JSON.parse(localStorage.getItem(REACTED_KEY) || "{}") || {}; } catch { return {}; } };
        const saveReacted = (value) => {
            const all = readReacted();
            if (value) all[slug] = value; else delete all[slug];
            const keys = Object.keys(all);
            if (keys.length > 300) keys.slice(0, keys.length - 300).forEach((key) => delete all[key]);
            try { localStorage.setItem(REACTED_KEY, JSON.stringify(all)); } catch { /* navigation privée */ }
        };
        const reactions = el("div", { className: "article-reactions", hidden: true, role: "group", ariaLabel: "Votre réaction à cet article" });
        reactions.append(el("p", { className: "article-end-label", text: "Votre réaction" }));
        const reactionRow = el("div", { className: "reaction-row" });
        let counts = null;
        let mine = readReacted()[slug] || null;
        const reactionButtons = REACTIONS.map(([kind, emoji, label]) => {
            const button = el("button", { type: "button", className: "reaction-btn", dataReaction: kind }, [
                el("span", { className: "reaction-emoji", ariaHidden: "true", text: emoji }),
                el("span", { className: "reaction-label", text: label }),
                el("span", { className: "reaction-count" })
            ]);
            button.addEventListener("click", () => react(kind, button));
            reactionRow.append(button);
            return button;
        });
        reactions.append(reactionRow);
        const paintReactions = () => {
            reactionButtons.forEach((button) => {
                const kind = button.dataset.reaction;
                const count = counts?.[kind] || 0;
                button.setAttribute("aria-pressed", String(mine === kind));
                button.querySelector(".reaction-count").textContent = count ? String(count) : "";
                button.setAttribute("aria-label", `${button.querySelector(".reaction-label").textContent}${count ? `, ${count}` : ""}`);
            });
        };
        async function react(kind, button) {
            const previous = mine;
            const next = previous === kind ? null : kind;
            // Affichage immédiat, corrigé par la réponse du serveur.
            const before = { ...counts };
            if (previous) counts[previous] = Math.max(0, (counts[previous] || 0) - 1);
            if (next) counts[next] = (counts[next] || 0) + 1;
            mine = next;
            paintReactions();
            if (next) { button.classList.remove("is-pop"); void button.offsetWidth; button.classList.add("is-pop"); haptic([8, 30, 8]); }
            try {
                const response = await fetch("/api/reactions", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ slug, kind: next, previous })
                });
                const result = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(result.error || "Réaction non enregistrée.");
                counts = result.counts;
                saveReacted(next);
            } catch (error) {
                counts = before;
                mine = previous;
                window.lenversToast?.(error.message, "error");
            }
            paintReactions();
        }
        const loadReactions = async () => {
            try {
                const response = await fetch(`/api/reactions?slug=${encodeURIComponent(slug)}`);
                const result = await response.json().catch(() => ({}));
                if (!response.ok || !result.counts) return; // pas encore disponible : le bloc reste masqué
                counts = result.counts;
                paintReactions();
                reactions.hidden = false;
            } catch { /* hors ligne : bloc masqué */ }
        };
        if ("IntersectionObserver" in window) {
            const reactionObserver = new IntersectionObserver((entries) => {
                if (!entries.some((entry) => entry.isIntersecting)) return;
                reactionObserver.disconnect();
                loadReactions();
            }, { rootMargin: "800px 0px" });
            reactionObserver.observe(share);
        } else {
            loadReactions();
        }
        end.append(reactions);

        // ── Écrire à la rédaction : un petit mot envoyé par mail, prérempli ──
        const message = el("div", { className: "article-message", role: "group", ariaLabel: "Écrire à la rédaction" });
        message.append(el("p", { className: "article-end-label", text: "Écrire à la rédaction" }));
        const messageField = el("textarea", {
            className: "article-message-input",
            rows: 3,
            maxLength: 1200,
            placeholder: "Une remarque, un complément, une question sur cet article…"
        });
        messageField.setAttribute("aria-label", "Votre message à la rédaction");
        const messageFoot = el("div", { className: "article-message-foot" });
        const messageHint = el("span", { className: "article-message-hint", text: `À ${CONTACT_EMAIL}` });
        const messageSend = el("a", { className: "article-message-send", href: "#" }, [
            el("span", { text: "Envoyer" }),
            icon(ICONS.arrow)
        ]);
        const updateMessageLink = () => {
            const body = `Bonjour,\n\nÀ propos de votre article « ${article.titre} » :\n${url}\n\n${messageField.value.trim() || ""}\n\n—`;
            messageSend.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Au sujet de « ${article.titre} »`)}&body=${encodeURIComponent(body)}`;
            messageSend.classList.toggle("is-ready", messageField.value.trim().length > 2);
        };
        messageField.addEventListener("input", updateMessageLink);
        messageSend.addEventListener("click", (event) => {
            if (!messageField.value.trim()) { event.preventDefault(); messageField.focus(); }
            else window.lenversToast?.("Votre message s’ouvre dans votre application mail.", "success");
        });
        updateMessageLink();
        messageFoot.append(messageHint, messageSend);
        message.append(messageField, messageFoot);
        end.append(message);

        end.append(share);

        // « Tu as tout lu ✓ » : trois articles à enchaîner, en carrousel glissable (grille sur ordinateur).
        // D'abord l'article suivant, puis les plus récents de la même rubrique, puis les plus récents du site.
        const pool = (typeof homeArticles !== "undefined" ? homeArticles : [])
            .filter((item) => item.slug && item.slug !== article.slug && item.isPublished !== false);
        const recent = (a, b) => (Date.parse(b.dateISO || b.date) || 0) - (Date.parse(a.dateISO || a.date) || 0);
        const picks = [];
        const pick = (item) => { if (item && !picks.some((chosen) => chosen.slug === item.slug) && picks.length < 3) picks.push(item); };
        // Sélection faite par article.js (« Ailleurs sur L'envers » prend d'autres articles) ; sinon, même logique ici.
        if (Array.isArray(window.currentArticleSuite) && window.currentArticleSuite.length) {
            window.currentArticleSuite.forEach(pick);
        } else {
            pick(next && pool.find((item) => item.slug === next.slug));
            pool.filter((item) => item.categoryKey === article.categoryKey).sort(recent).forEach(pick);
            [...pool].sort(recent).forEach(pick);
        }
        if (picks.length) {
            const done = el("section", { className: "end-reco", ariaLabel: "Continuer la lecture" });
            const sameCategory = picks.every((item) => item.categoryKey === article.categoryKey);
            done.append(el("div", { className: "end-reco-head" }, [
                el("p", { className: "end-reco-done" }, [
                    el("span", { className: "end-reco-check", ariaHidden: "true" }),
                    el("span", { text: "Tu as tout lu" })
                ]),
                el("h2", { className: "end-reco-title", text: sameCategory ? `La suite en ${article.categoryTitle || article.categorie}` : "La suite pour toi" })
            ]));
            const track = el("div", { className: "end-reco-track" });
            picks.forEach((item) => {
                const card = el("a", { className: "end-reco-card", href: `article.html?slug=${encodeURIComponent(item.slug)}` });
                const media = el("span", { className: "end-reco-media" });
                const img = el("img", { src: (typeof articleImageUrl === "function" ? articleImageUrl(item, 800) : item.image) || "", alt: "", loading: "lazy", decoding: "async" });
                const fallback = typeof mediaData !== "undefined" ? mediaData[item.categoryKey]?.image : "";
                img.addEventListener("error", () => {
                    if (item.image && img.src !== item.image && !img.dataset.retried) { img.dataset.retried = "1"; img.src = item.image; }
                    else if (fallback && img.src !== fallback) img.src = fallback;
                    else img.remove();
                });
                media.append(img);
                const minutes = typeof readingMinutesOf === "function" ? readingMinutesOf(item) : 0;
                card.append(media, el("span", { className: "end-reco-copy" }, [
                    el("span", { className: "end-reco-tag", text: item.categoryTitle || item.categorie || "" }),
                    el("strong", { text: item.titre }),
                    el("span", { className: "end-reco-meta", text: minutes ? `${minutes} min de lecture` : "" })
                ]));
                card.addEventListener("click", () => haptic(8));
                track.append(card);
            });
            done.append(track);
            end.append(done);
            // La coche se dessine quand le bloc arrive à l'écran.
            if ("IntersectionObserver" in window) {
                const seen = new IntersectionObserver((entries) => {
                    if (!entries.some((entry) => entry.isIntersecting)) return;
                    seen.disconnect();
                    done.classList.add("is-done");
                    haptic([8, 40, 8]);
                }, { threshold: 0.4 });
                seen.observe(done);
            } else {
                done.classList.add("is-done");
            }
        }

        // Alertes : seulement si le navigateur peut les recevoir (ou iPhone avec l'appli à installer).
        const push = window.lenversPush;
        if (push) {
            const alerts = el("div", { className: "article-end-alerts", hidden: true });
            const alertsText = el("p", { text: "Recevez une alerte sur cet appareil quand un article important sort." });
            const alertsButton = el("button", { type: "button", className: "end-btn" });
            const refresh = async () => {
                const state = await push.state().catch(() => "unsupported");
                alerts.hidden = state === "unsupported";
                alertsButton.dataset.state = state;
                alertsButton.disabled = state === "blocked";
                alertsButton.textContent = state === "on" ? "Alertes activées ✓"
                    : state === "blocked" ? "Bloquées par le navigateur"
                    : state === "needs-install" ? "Installer l’appli pour les alertes"
                    : "Activer les alertes";
            };
            alertsButton.addEventListener("click", async () => {
                alertsButton.disabled = true;
                await push.toggle();
                refresh();
            });
            window.addEventListener("lenvers:push-changed", refresh);
            alerts.append(alertsText, alertsButton);
            end.append(alerts);
            refresh();
        }

        const letter = el("form", { className: "article-end-letter", noValidate: true });
        const emailId = "end-letter-email";
        const status = el("p", { className: "article-end-status", role: "status", ariaLive: "polite" });
        const email = el("input", { type: "email", id: emailId, name: "email", required: true, autocomplete: "email", placeholder: "votre@email.fr" });
        const trap = el("input", { type: "text", name: "website", tabIndex: -1, autocomplete: "off", className: "visually-hidden-trap", ariaHidden: "true" });
        const submit = el("button", { type: "submit", className: "end-btn is-solid", text: "Je m’inscris" });
        letter.append(
            el("div", {}, [
                el("p", { className: "article-end-label", text: "La lettre du soir" }),
                el("label", { for: emailId, text: "L’essentiel de la journée, chaque soir à 18 h, dans votre boîte mail." })
            ]),
            el("div", { className: "article-end-letter-row" }, [email, trap, submit]),
            status
        );
        letter.addEventListener("submit", async (event) => {
            event.preventDefault();
            status.className = "article-end-status";
            if (!email.value.trim() || !email.checkValidity()) {
                status.textContent = "Indique une adresse e-mail valide.";
                status.classList.add("is-error");
                email.focus();
                return;
            }
            submit.disabled = true;
            status.textContent = "Inscription en cours…";
            try {
                const response = await fetch("/api/newsletter", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: email.value, website: trap.value, source: "article" })
                });
                const result = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(result.error || "L’inscription a échoué. Réessaie dans un instant.");
                status.textContent = result.message || "Inscription enregistrée.";
                status.classList.add("is-success");
                window.lenversConfetti?.();
                letter.reset();
            } catch (error) {
                status.textContent = error.message === "Failed to fetch" ? "Connexion impossible. Vérifie ta connexion internet." : error.message;
                status.classList.add("is-error");
            } finally {
                submit.disabled = false;
            }
        });
        end.append(letter);

        const report = el("a", {
            className: "article-end-report",
            href: `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Erreur dans l’article : ${article.titre}`)}&body=${encodeURIComponent(`Bonjour,\n\nJe pense avoir repéré une erreur dans cet article :\n${url}\n\nPassage concerné :\n\nCorrection proposée :\n`)}`
        }, [icon(ICONS.flag), "Signaler une erreur"]);
        end.append(report);

        document.querySelector(".article-body-layout")?.after(end);

        // ── Glisser vers la gauche : article suivant (mobile) ──
        if (next && window.matchMedia("(pointer: coarse)").matches) {
            let startX = 0;
            let startY = 0;
            let tracking = false;
            const hint = el("div", { className: "swipe-next-hint", ariaHidden: "true" }, [el("span", { text: "Article suivant" }), icon(ICONS.arrow)]);
            document.body.append(hint);
            const area = document.querySelector(".article-detail");
            area.addEventListener("touchstart", (event) => {
                const touch = event.touches[0];
                // Pas depuis le bord gauche (retour arrière du système) ni sur un lien ou une vidéo.
                tracking = event.touches.length === 1 && touch.clientX > 24 && !event.target.closest("a, button, input, video, iframe");
                startX = touch.clientX;
                startY = touch.clientY;
            }, { passive: true });
            area.addEventListener("touchmove", (event) => {
                if (!tracking) return;
                const dx = event.touches[0].clientX - startX;
                const dy = event.touches[0].clientY - startY;
                if (Math.abs(dy) > Math.abs(dx) * 0.8) {
                    tracking = false;
                    hint.style.setProperty("--swipe", "0");
                    return;
                }
                hint.style.setProperty("--swipe", String(Math.min(1, Math.max(0, -dx / 120))));
            }, { passive: true });
            area.addEventListener("touchend", (event) => {
                const dx = event.changedTouches[0].clientX - startX;
                hint.style.setProperty("--swipe", "0");
                if (tracking && dx < -120) {
                    hint.classList.add("is-going");
                    haptic(18);
                    (window.lenversGo || ((url) => { window.location.href = url; }))(`article.html?slug=${encodeURIComponent(next.slug)}`);
                }
                tracking = false;
            }, { passive: true });
        }

        // ── Mode lecture : seulement le texte, sur fond papier, sans rien autour ──
        const readingModeButton = el("button", { type: "button", className: "reading-tool reading-mode-toggle", ariaPressed: "false" },
            [icon(ICONS.book), el("span", { text: "Mode lecture" })]);
        const exitReading = el("button", { type: "button", className: "reading-mode-exit", ariaLabel: "Quitter le mode lecture", text: "Quitter le mode lecture ×" });
        const setReadingMode = (on) => {
            document.documentElement.classList.toggle("reading-mode", on);
            readingModeButton.setAttribute("aria-pressed", String(on));
            if (on) {
                document.body.append(exitReading);
                document.querySelector(".article-header")?.scrollIntoView({ behavior: "smooth", block: "start" });
            } else {
                exitReading.remove();
            }
            window.dispatchEvent(new CustomEvent("lenvers:reading-mode", { detail: { on } }));
        };
        readingModeButton.addEventListener("click", () => setReadingMode(!document.documentElement.classList.contains("reading-mode")));
        exitReading.addEventListener("click", () => setReadingMode(false));
        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && document.documentElement.classList.contains("reading-mode")) setReadingMode(false);
        });
        tools.append(el("span", { className: "reading-tools-sep", ariaHidden: "true" }), readingModeButton);

        // ── Barre d'actions flottante (téléphone) : écouter, taille, enregistrer, partager ──
        if (window.matchMedia("(max-width: 800px)").matches) {
            const bar = el("div", { className: "article-action-bar", role: "toolbar", ariaLabel: "Actions de l’article" });
            const action = (name, label, handler) => {
                const button = el("button", { type: "button", className: `action-${name}`, ariaLabel: label }, [icon(ICONS[name]), el("span", { text: label })]);
                button.addEventListener("click", () => {
                    haptic();
                    handler(button);
                });
                bar.append(button);
                return button;
            };
            const listenButton = document.querySelector(".reading-listen");
            if (listenButton) {
                const barListen = action("listen", "Écouter", () => listenButton.click());
                new MutationObserver(() => {
                    const on = listenButton.getAttribute("aria-pressed") === "true";
                    barListen.classList.toggle("is-on", on);
                    barListen.querySelector("span").textContent = on ? "Pause" : "Écouter";
                }).observe(listenButton, { attributes: true, attributeFilter: ["aria-pressed"] });
            }
            action("size", "Taille", () => {
                // Agrandit à chaque toucher, puis revient à la plus petite taille.
                if (sizeIndex >= SIZES.length - 1) sizeIndex = 0;
                else sizeIndex += 1;
                applySize();
                window.lenversToast?.(`Taille du texte : ${Math.round(SIZES[sizeIndex] * 100)} %`);
            });
            // Mode lecture : sur téléphone, la ligne d'outils sous le titre est masquée, il passe ici.
            const barReading = action("book", "Lecture", () => readingModeButton.click());
            window.addEventListener("lenvers:reading-mode", (event) => barReading.classList.toggle("is-on", event.detail.on));
            const saveSource = () => document.querySelector(".article-byline .save-btn");
            const barSave = action("save", "Enregistrer", () => saveSource()?.click());
            let wasSaved = null;
            const syncSave = () => {
                const saved = saveSource()?.getAttribute("aria-pressed") === "true";
                barSave.classList.toggle("is-on", saved);
                barSave.querySelector("span").textContent = saved ? "Enregistré" : "Enregistrer";
                // Même animation que le marque-page des cartes, seulement quand l'état change vraiment.
                if (wasSaved !== null && wasSaved !== saved) {
                    const flash = saved ? "just-saved" : "just-unsaved";
                    barSave.classList.remove("just-saved", "just-unsaved");
                    void barSave.offsetWidth;
                    barSave.classList.add(flash);
                    window.setTimeout(() => barSave.classList.remove(flash), 720);
                }
                wasSaved = saved;
            };
            window.setTimeout(() => {
                const source = saveSource();
                if (source) new MutationObserver(syncSave).observe(source, { attributes: true, attributeFilter: ["aria-pressed"] });
                syncSave();
            }, 300);
            action("share", "Partager", async () => {
                try {
                    if (navigator.share) await navigator.share({ title: article.titre, url });
                    else {
                        await navigator.clipboard.writeText(url);
                        window.lenversToast?.("Lien copié.", "success");
                    }
                } catch { /* partage annulé */ }
            });
            document.body.append(bar);
            document.documentElement.classList.add("has-action-bar");

            // Se cache quand on lit (défilement vers le bas), revient quand on remonte.
            let lastY = window.scrollY;
            let ticking = false;
            window.addEventListener("scroll", () => {
                if (ticking) return;
                ticking = true;
                requestAnimationFrame(() => {
                    const y = window.scrollY;
                    const nearEnd = y + window.innerHeight > document.documentElement.scrollHeight - 200;
                    if (Math.abs(y - lastY) > 6) bar.classList.toggle("is-hidden", y > lastY && y > 300 && !nearEnd);
                    lastY = y;
                    ticking = false;
                });
            }, { passive: true });
        }
    }

    if (window.currentArticle) setup(window.currentArticle);
    else window.addEventListener("lenvers:article-ready", (event) => setup(event.detail.article), { once: true });
})();
