// ==========================================================================
// LECTURES SAUVEGARDÉES
// Stockage local des slugs mis de côté, bouton marque-page et page Mes lectures.
// Prévu pour être remplacé plus tard par Supabase : toute la lecture et
// l'écriture passe par savedArticles, il n'y aura que cet objet à rebrancher.
// ==========================================================================
const savedArticles = (() => {
    const KEY = "lenvers.saved.v1";

    function read() {
        try {
            const raw = window.localStorage.getItem(KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed.filter((slug) => typeof slug === "string") : [];
        } catch {
            return [];
        }
    }

    function write(slugs) {
        try {
            window.localStorage.setItem(KEY, JSON.stringify(slugs));
            return true;
        } catch {
            return false;
        }
    }

    return {
        list: read,
        has(slug) {
            return read().includes(slug);
        },
        toggle(slug) {
            const slugs = read();
            const index = slugs.indexOf(slug);
            if (index === -1) slugs.unshift(slug);
            else slugs.splice(index, 1);
            write(slugs);
            return index === -1;
        },
        remove(slug) {
            write(read().filter((item) => item !== slug));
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
        toast.dataset.timer = String(window.setTimeout(() => {
            toast.classList.remove("is-visible");
        }, 2400));
    }

    function syncButton(button, isSaved) {
        button.classList.toggle("is-saved", isSaved);
        button.setAttribute("aria-pressed", String(isSaved));
        button.setAttribute("aria-label", isSaved ? "Retirer de mes lectures" : "Sauvegarder pour plus tard");
    }

    function createSaveButton(slug) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "save-btn";
        button.dataset.slug = slug;
        button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>';
        syncButton(button, savedArticles.has(slug));

        button.addEventListener("click", (event) => {
            // Le bouton est posé sur des cartes qui sont des liens : on bloque la navigation.
            event.preventDefault();
            event.stopPropagation();
            const nowSaved = savedArticles.toggle(slug);
            syncButton(button, nowSaved);
            announce(nowSaved ? "Article sauvegardé dans Mes lectures." : "Article retiré de Mes lectures.");
            document.querySelectorAll(`.save-btn[data-slug="${CSS.escape(slug)}"]`).forEach((other) => {
                if (other !== button) syncButton(other, nowSaved);
            });
        });
        return button;
    }

    // Expose la fabrique pour les autres scripts qui construisent des cartes.
    window.createSaveButton = createSaveButton;

    function slugFromHref(href) {
        try {
            const url = new URL(href, window.location.href);
            return url.searchParams.get("slug");
        } catch {
            return null;
        }
    }

    function decorateCards() {
        document.querySelectorAll(".home-article-card, .related-card").forEach((card) => {
            if (card.querySelector(".save-btn")) return;
            const link = card.matches("a") ? card : card.querySelector("a[href*='slug=']");
            if (!link) return;
            const slug = slugFromHref(link.getAttribute("href"));
            if (!slug) return;
            card.append(createSaveButton(slug));
        });
    }

    function setupArticlePage() {
        const byline = document.querySelector(".article-byline");
        if (!byline) return;
        const slug = new URLSearchParams(window.location.search).get("slug");
        if (!slug) return;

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
        // Les cartes de l'accueil et des articles liés sont créées par d'autres
        // scripts : on repasse une fois le rendu terminé.
        window.setTimeout(decorateCards, 0);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", start, { once: true });
    } else {
        start();
    }
})();