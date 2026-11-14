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
        if (meta) meta.content = theme === "dark" ? "#10151b" : "#D3E4F1";
    }

    // Appliqué immédiatement, avant que la page ne s'affiche : pas de flash blanc
    // quand on arrive en mode sombre.
    applyTheme(resolvedTheme());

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
                applyTheme(next);
                try {
                    window.localStorage.setItem(STORAGE_KEY, next);
                } catch {
                    // Stockage indisponible : le thème reste valable pour cette page uniquement.
                }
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