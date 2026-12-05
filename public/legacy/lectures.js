// Les visiteurs non connectés gardent leurs lectures sur cet appareil.
const savedArticles = (() => {
    const KEY = "lenvers.saved.v1";
    let slugs = readLocal();
    let accountSynced = false;

    function readLocal() {
        try {
            const parsed = JSON.parse(window.localStorage.getItem(KEY) || "[]");
            return Array.isArray(parsed) ? parsed.filter((slug) => typeof slug === "string") : [];
        } catch (error) {
            console.error("Impossible de lire les lectures locales.", error);
            return [];
        }
    }

    function writeLocal() {
        try {
            window.localStorage.setItem(KEY, JSON.stringify(slugs));
        } catch (error) {
            console.error("Impossible d’enregistrer les lectures locales.", error);
            throw new Error("Le stockage de ce navigateur est indisponible.");
        }
    }

    async function request(url, options) {
        const response = await fetch(url, options);
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw Object.assign(new Error(result.error || `Requête impossible (${response.status}).`), { status: response.status });
        return result;
    }

    async function synchronize() {
        try {
            const result = await request("/api/reader/favorites", { cache: "no-store" });
            // Visiteur sans compte : on garde simplement les lectures de cet appareil.
            if (result.signedIn === false) throw Object.assign(new Error("Non connecté."), { status: 401 });
            const localSlugs = readLocal();
            const remoteSlugs = result.slugs;
            for (const slug of localSlugs) {
                if (!remoteSlugs.includes(slug)) {
                    try {
                        await request("/api/reader/favorites", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ slug, saved: true })
                        });
                        remoteSlugs.push(slug);
                    } catch (error) {
                        // Article supprimé ou renommé depuis : on l'ignore au lieu
                        // de bloquer toute la synchronisation.
                        if (error.status !== 404 && error.status !== 400) throw error;
                    }
                }
            }
            slugs = remoteSlugs;
            accountSynced = true;
        } catch (error) {
            if (error.status !== 401) console.error("Impossible de synchroniser les lectures du compte.", error);
        }
        window.dispatchEvent(new CustomEvent("lenvers:favorites-ready"));
    }

    window.savedArticlesReady = synchronize();

    return {
        list() {
            return [...slugs];
        },
        has(slug) {
            return slugs.includes(slug);
        },
        isAccountSynced() {
            return accountSynced;
        },
        async toggle(slug) {
            const saved = !slugs.includes(slug);
            if (accountSynced) {
                try {
                    await request("/api/reader/favorites", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ slug, saved })
                    });
                } catch (error) {
                    if (error.status !== 401) throw error;
                    accountSynced = false;
                }
            }
            if (!accountSynced) {
                slugs = saved ? [slug, ...slugs] : slugs.filter((item) => item !== slug);
                writeLocal();
            } else {
                slugs = saved ? [slug, ...slugs] : slugs.filter((item) => item !== slug);
            }
            window.dispatchEvent(new CustomEvent("lenvers:favorites-changed", { detail: { slug, saved } }));
            return { saved, accountSynced };
        },
        async remove(slug) {
            if (!slugs.includes(slug)) return;
            if (accountSynced) {
                try {
                    await request("/api/reader/favorites", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ slug, saved: false })
                    });
                } catch (error) {
                    if (error.status !== 401) throw error;
                    accountSynced = false;
                }
            }
            slugs = slugs.filter((item) => item !== slug);
            if (!accountSynced) writeLocal();
            window.dispatchEvent(new CustomEvent("lenvers:favorites-changed", { detail: { slug, saved: false } }));
        }
    };
})();

(() => {
    function announce(message) {
        let toast = document.querySelector(".toast");
        if (!toast) {
            toast = document.createElement("div");
            toast.className = "toast";
            toast.setAttribute("role", "status");
            toast.setAttribute("aria-live", "polite");
            document.body.append(toast);
        }
        toast.textContent = message;
        toast.classList.add("is-visible");
        window.clearTimeout(toast.dataset.timer);
        toast.dataset.timer = String(window.setTimeout(() => toast.classList.remove("is-visible"), 3200));
    }

    function syncButton(button, isSaved) {
        button.classList.toggle("is-saved", isSaved);
        button.setAttribute("aria-pressed", String(isSaved));
        button.setAttribute("aria-label", isSaved ? "Retirer de mes lectures" : "Sauvegarder pour plus tard");
    }

    function syncAllButtons() {
        document.querySelectorAll(".save-btn").forEach((button) => {
            syncButton(button, savedArticles.has(button.dataset.slug));
        });
    }

    function createSaveButton(slug) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "save-btn";
        button.dataset.slug = slug;
        button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>';
        syncButton(button, savedArticles.has(slug));

        button.addEventListener("click", async (event) => {
            event.preventDefault();
            event.stopPropagation();
            button.disabled = true;
            try {
                const result = await savedArticles.toggle(slug);
                document.querySelectorAll(`.save-btn[data-slug="${CSS.escape(slug)}"]`).forEach((other) => {
                    syncButton(other, result.saved);
                });
                // Marque-page animé : il tombe et se remplit (enregistré), ou se soulève (retiré).
                const flash = result.saved ? "just-saved" : "just-unsaved";
                button.classList.remove("just-saved", "just-unsaved");
                void button.offsetWidth;
                button.classList.add(flash);
                window.clearTimeout(Number(button.dataset.flashTimer));
                button.dataset.flashTimer = String(window.setTimeout(() => button.classList.remove(flash), 720));
                if (result.saved) window.lenversHaptic?.(15);
                announce(result.saved
                    ? result.accountSynced
                        ? "Article ajouté à tes lectures synchronisées."
                        : "Article enregistré sur cet appareil. Connecte-toi pour le retrouver ailleurs."
                    : "Article retiré de Mes lectures.");
            } catch (error) {
                console.error("Impossible de modifier les lectures sauvegardées.", error);
                announce(error.message || "Impossible de sauvegarder cet article.");
            } finally {
                button.disabled = false;
            }
        });
        return button;
    }

    window.createSaveButton = createSaveButton;
    window.decorateSavedArticleCards = decorateCards;

    function slugFromHref(href) {
        try {
            return new URL(href, window.location.href).searchParams.get("slug");
        } catch {
            return null;
        }
    }

    function decorateCards() {
        document.querySelectorAll(".home-article-card, .related-card, .rub-card, .rub-featured-card").forEach((card) => {
            if (card.querySelector(".save-btn")) return;
            const link = card.matches("a") ? card : card.querySelector("a[href*='slug=']");
            if (!link) return;
            const slug = slugFromHref(link.getAttribute("href"));
            if (slug) card.append(createSaveButton(slug));
        });
    }

    function setupArticlePage() {
        const byline = document.querySelector(".article-byline");
        if (!byline) return;
        const slug = new URLSearchParams(window.location.search).get("slug");
        if (!slug || byline.querySelector(".save-btn")) return;
        // Pas de bouton pour un article inexistant (il serait enregistré pour rien).
        // Si l'article vient de Supabase, l'événement lenvers:data-loaded relancera cette fonction.
        if (typeof getArticleBySlug === "function" && !getArticleBySlug(slug)) return;

        const button = createSaveButton(slug);
        button.classList.add("save-btn-inline");
        const label = document.createElement("span");
        label.className = "save-btn-label";
        label.textContent = "Lire plus tard";
        button.append(label);
        byline.append(button);
    }

    function start() {
        decorateCards();
        setupArticlePage();
    }

    window.addEventListener("lenvers:favorites-ready", syncAllButtons);
    window.addEventListener("lenvers:data-loaded", () => {
        decorateCards();
        setupArticlePage();
    });
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", start, { once: true });
    } else {
        start();
    }
})();
