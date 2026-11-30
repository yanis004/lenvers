(() => {
    const STORAGE_KEY = "lenvers.theme";

    function storedTheme() {
        try {
            return window.localStorage.getItem(STORAGE_KEY);
        } catch {
            return null;
        }
    }

    function systemPrefersDark() {
        return window.matchMedia("(prefers-color-scheme: dark)").matches;
    }

    function resolvedTheme() {
        return storedTheme() || (systemPrefersDark() ? "dark" : "light");
    }

    function applyTheme(theme) {
        document.documentElement.dataset.theme = theme;
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.content = theme === "dark" ? "#0b0d10" : "#D3E4F1";
    }

    // Appliqué immédiatement, avant que la page ne s'affiche : pas de flash blanc
    // quand on arrive en mode sombre.
    applyTheme(resolvedTheme());

    function showSyncError(message) {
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
        toast.dataset.timer = String(window.setTimeout(() => toast.classList.remove("is-visible"), 3000));
    }

    async function syncThemeFromAccount() {
        const response = await fetch("/api/reader/preferences", { cache: "no-store" });
        if (response.status === 401) return;
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || `Chargement des préférences impossible (${response.status}).`);
        if (result.theme === "light" || result.theme === "dark") {
            applyTheme(result.theme);
            try {
                window.localStorage.setItem(STORAGE_KEY, result.theme);
            } catch {
                // La préférence distante reste appliquée à cette page.
            }
        }
    }

    syncThemeFromAccount().catch((error) => {
        console.error("Impossible de synchroniser le thème du lecteur.", error);
        if (document.body) showSyncError("Les préférences du compte n’ont pas pu être chargées.");
    });

    function setupToggle() {
        const buttons = document.querySelectorAll(".theme-toggle");
        if (!buttons.length) return;

        const syncButtons = () => {
            const isDark = document.documentElement.dataset.theme === "dark";
            buttons.forEach((button) => {
                button.setAttribute("aria-pressed", String(isDark));
                button.setAttribute("aria-label", isDark ? "Basculer en mode clair" : "Basculer en mode sombre");
            });
        };
        syncButtons();

        buttons.forEach((button) => {
            button.addEventListener("click", () => {
                const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
                // Bascule en douceur : le nouveau thème s'étend en cercle depuis le bouton.
                const root = document.documentElement;
                const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                if (document.startViewTransition && !calm) {
                    const box = button.getBoundingClientRect();
                    const x = box.left + box.width / 2;
                    const y = box.top + box.height / 2;
                    root.style.setProperty("--theme-x", `${x}px`);
                    root.style.setProperty("--theme-y", `${y}px`);
                    root.style.setProperty("--theme-r", `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`);
                    root.classList.add("theme-switching");
                    try {
                        const transition = document.startViewTransition(() => applyTheme(next));
                        transition.finished.finally(() => root.classList.remove("theme-switching"));
                        transition.ready.catch(() => { /* animation interrompue : le thème est quand même appliqué */ });
                    } catch {
                        root.classList.remove("theme-switching");
                        applyTheme(next);
                    }
                } else {
                    applyTheme(next);
                }
                try {
                    window.localStorage.setItem(STORAGE_KEY, next);
                } catch {
                    // Stockage indisponible : le thème reste valable pour cette page uniquement.
                }
                fetch("/api/reader/preferences", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ theme: next })
                }).then(async (response) => {
                    if (response.status === 401) return;
                    const result = await response.json().catch(() => ({}));
                    if (!response.ok) throw new Error(result.error || `Enregistrement impossible (${response.status}).`);
                }).catch((error) => {
                    console.error("Impossible de synchroniser le thème du lecteur.", error);
                    showSyncError("Le thème est appliqué ici, mais n’a pas pu être synchronisé avec le compte.");
                });
                syncButtons();
            });
        });

        // Tant que le visiteur n'a pas choisi lui-même, on suit le réglage du système.
        window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (event) => {
            if (storedTheme()) return;
            applyTheme(event.matches ? "dark" : "light");
            syncButtons();
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", setupToggle, { once: true });
    } else {
        setupToggle();
    }
})();

// Transitions entre les pages : une animation interrompue (clic rapide, retour arrière)
// est annulée par le navigateur. On l'ignore proprement au lieu de laisser une erreur dans la console.
(() => {
    const quiet = (transition) => {
        if (!transition) return;
        transition.ready?.catch(() => {});
        transition.finished?.catch(() => {});
        transition.updateCallbackDone?.catch(() => {});
    };
    window.addEventListener("pagereveal", (event) => quiet(event.viewTransition));
    window.addEventListener("pageswap", (event) => quiet(event.viewTransition));
})();

// Transition « la photo glisse jusqu'à l'article » : sur la page article, la grande photo reprend
// le nom de transition donné à la vignette cliquée (voir site.js). Sans support : simple fondu.
window.addEventListener("pagereveal", (event) => {
    if (!event.viewTransition) return;
    let stored = null;
    try { stored = JSON.parse(sessionStorage.getItem("lenvers-vt") || "null"); } catch { stored = null; }
    if (!stored || Date.now() - stored.at > 8000) return;
    const slug = new URLSearchParams(location.search).get("slug");
    const hero = document.getElementById("article-image");
    if (!hero || slug !== stored.slug) return;
    const ready = hero.complete && hero.naturalWidth > 0 && !/photo-1499856871958/.test(hero.src);
    if (!ready && stored.src) {
        // On reprend la vignette déjà chargée : la photo s'affiche tout de suite, sans case vide.
        hero.dataset.vt = "1";
        hero.dataset.fade = "off";
        hero.src = stored.src;
    }
    hero.style.viewTransitionName = "article-photo";
    event.viewTransition.finished.finally(() => { hero.style.viewTransitionName = ""; }).catch(() => {});
    try { sessionStorage.removeItem("lenvers-vt"); } catch { /* stockage indisponible */ }
});
