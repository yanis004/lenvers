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

        // ── Écouter l'article (synthèse vocale du navigateur) ──
        const tools = el("div", { className: "reading-tools", role: "group", ariaLabel: "Outils de lecture" });
        const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
        if (synth) {
            const listen = el("button", { type: "button", className: "reading-tool reading-listen", ariaPressed: "false" });
            const listenLabel = el("span", { text: "Écouter" });
            const stop = el("button", { type: "button", className: "reading-tool reading-stop", ariaLabel: "Arrêter la lecture audio", hidden: true }, [icon(ICONS.stop)]);
            listen.append(icon(ICONS.play), listenLabel);
            let state = "idle";
            const setState = (nextState) => {
                state = nextState;
                listen.querySelector("svg").innerHTML = state === "playing" ? ICONS.pause : ICONS.play;
                listenLabel.textContent = state === "playing" ? "Pause" : state === "paused" ? "Reprendre" : "Écouter";
                listen.setAttribute("aria-pressed", String(state === "playing"));
                stop.hidden = state === "idle";
            };
            const chunks = () => {
                // Titre, chapô puis chaque intertitre et paragraphe : des phrases courtes,
                // car certains navigateurs coupent les énoncés trop longs.
                const parts = [article.titre, article.desc];
                body.querySelectorAll("h2, h3, p:not(.article-source)").forEach((node) => parts.push(node.textContent));
                return parts.map((text) => String(text || "").trim()).filter(Boolean)
                    .flatMap((text) => text.match(/[^.!?…]+[.!?…]*\s*/g) || [text])
                    .reduce((list, sentence) => {
                        const last = list[list.length - 1];
                        if (last && last.length + sentence.length < 220) list[list.length - 1] = last + sentence;
                        else list.push(sentence);
                        return list;
                    }, []);
            };
            const pickVoice = () => {
                const voices = synth.getVoices().filter((voice) => /^fr(-|_|$)/i.test(voice.lang));
                return voices.find((voice) => /fr-FR/i.test(voice.lang) && /natural|google|premium|enhanced|amélie|thomas/i.test(voice.name))
                    || voices.find((voice) => /fr-FR/i.test(voice.lang)) || voices[0] || null;
            };
            const speak = () => {
                synth.cancel();
                const list = chunks();
                const voice = pickVoice();
                list.forEach((text, index) => {
                    const utterance = new SpeechSynthesisUtterance(text);
                    utterance.lang = "fr-FR";
                    if (voice) utterance.voice = voice;
                    utterance.rate = 1.02;
                    if (index === list.length - 1) utterance.addEventListener("end", () => setState("idle"));
                    utterance.addEventListener("error", (event) => {
                        if (event.error !== "interrupted" && event.error !== "canceled") setState("idle");
                    });
                    synth.speak(utterance);
                });
                setState("playing");
            };
            listen.addEventListener("click", () => {
                if (state === "idle") speak();
                else if (state === "playing") { synth.pause(); setState("paused"); }
                else { synth.resume(); setState("playing"); }
            });
            stop.addEventListener("click", () => { synth.cancel(); setState("idle"); });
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

        if (saved && saved.ratio > 0.08 && window.scrollY < 80 && !window.location.hash) {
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
        share.append(shareRow);
        end.append(share);

        if (next) {
            const nextLink = el("a", { className: "article-end-next", href: `article.html?slug=${encodeURIComponent(next.slug)}` });
            const img = el("img", { src: next.image || "", alt: "", loading: "lazy" });
            img.addEventListener("error", () => img.remove());
            nextLink.append(
                img,
                el("span", { className: "article-end-next-text" }, [
                    el("span", { className: "article-end-label", text: next.categoryKey === article.categoryKey ? `À lire ensuite en ${next.categorie}` : "À lire ensuite" }),
                    el("strong", { text: next.titre })
                ]),
                icon(ICONS.arrow)
            );
            end.append(nextLink);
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
                    window.location.href = `article.html?slug=${encodeURIComponent(next.slug)}`;
                }
                tracking = false;
            }, { passive: true });
        }
    }

    if (window.currentArticle) setup(window.currentArticle);
    else window.addEventListener("lenvers:article-ready", (event) => setup(event.detail.article), { once: true });
})();
