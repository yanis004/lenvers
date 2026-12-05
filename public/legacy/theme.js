// ── Retour haptique (téléphone) ──
// Android : vibration courte (navigator.vibrate). iPhone (iOS 18 et plus) : Safari n'a pas de vibration,
// mais basculer un interrupteur natif (<input type="checkbox" switch>) produit le « tic » du système.
// Les navigateurs ne l'autorisent qu'après un toucher de l'utilisateur sur la page.
(() => {
    const coarse = window.matchMedia("(pointer: coarse)");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const canVibrate = typeof navigator.vibrate === "function";
    let iosSwitch = null;
    const iosTick = () => {
        if (!document.body) return false;
        if (!iosSwitch) {
            iosSwitch = document.createElement("label");
            iosSwitch.setAttribute("aria-hidden", "true");
            iosSwitch.style.cssText = "position:fixed;left:-20px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
            const input = document.createElement("input");
            input.type = "checkbox";
            input.setAttribute("switch", "");
            input.tabIndex = -1;
            iosSwitch.append(input);
            document.body.append(iosSwitch);
        }
        iosSwitch.click();
        return true;
    };
    window.lenversHaptic = (pattern = 12) => {
        if (!coarse.matches || calm.matches) return false;
        try {
            if (canVibrate) return navigator.vibrate(pattern);
            return iosTick();
        } catch {
            return false;
        }
    };
})();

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

    // Le thème n'est enregistré sur le compte que si un lecteur est connecté.
    let accountSignedIn = false;

    async function syncThemeFromAccount() {
        const response = await fetch("/api/reader/preferences", { cache: "no-store" });
        if (response.status === 401) return;
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || `Chargement des préférences impossible (${response.status}).`);
        if (result.signedIn === false) return;
        accountSignedIn = true;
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
                        // Animation interrompue (double clic rapide) : le thème est quand même appliqué.
                        transition.ready.catch(() => {});
                        transition.updateCallbackDone.catch(() => {});
                        transition.finished.catch(() => {}).finally(() => root.classList.remove("theme-switching"));
                        // Pendant le cercle (~0,5 s), le navigateur ne transmet pas les touchers à la page.
                        // Un toucher termine donc l'animation tout de suite, et l'appui est rendu au bon bouton.
                        const passTouch = (down) => {
                            try { transition.skipTransition(); } catch { /* déjà terminée */ }
                            window.addEventListener("pointerup", (up) => {
                                const target = document.elementFromPoint(up.clientX, up.clientY)
                                    ?.closest("a[href], button, input, select, textarea, label, [role='button']");
                                if (!target || Math.hypot(up.clientX - down.clientX, up.clientY - down.clientY) > 12) return;
                                let delivered = false;
                                const seen = (click) => { if (target.contains(click.target)) delivered = true; };
                                document.addEventListener("click", seen, { capture: true, once: true });
                                window.setTimeout(() => {
                                    document.removeEventListener("click", seen, true);
                                    if (!delivered) target.click();
                                }, 0);
                            }, { capture: true, once: true });
                        };
                        window.addEventListener("pointerdown", passTouch, { capture: true, once: true });
                        transition.finished.finally(() => window.removeEventListener("pointerdown", passTouch, true)).catch(() => {});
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
                if (accountSignedIn) fetch("/api/reader/preferences", {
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
(() => {
    const readStore = (key) => {
        try {
            const value = JSON.parse(sessionStorage.getItem(key) || "null");
            sessionStorage.removeItem(key);
            return value && Date.now() - value.at < 8000 ? value : null;
        } catch {
            return null;
        }
    };
    const inView = (element) => {
        const box = element.getBoundingClientRect();
        return box.width > 0 && box.bottom > 0 && box.top < window.innerHeight;
    };
    // Pendant le vol de la photo, aucun effet de chargement ne doit la masquer ou la recadrer.
    const flying = (transition, element) => {
        const root = document.documentElement;
        root.classList.add("vt-photo");
        element.style.viewTransitionName = "article-photo";
        transition.finished.finally(() => {
            element.style.viewTransitionName = "";
            window.setTimeout(() => root.classList.remove("vt-photo"), 60);
        }).catch(() => {});
    };

    window.addEventListener("pagereveal", (event) => {
        if (!event.viewTransition) return;

        // Aller : la vignette cliquée devient la grande photo de l'article.
        const forward = readStore("lenvers-vt");
        const hero = document.getElementById("article-image");
        if (forward && hero && new URLSearchParams(location.search).get("slug") === forward.slug) {
            const ready = hero.complete && hero.naturalWidth > 0 && !/photo-1499856871958/.test(hero.src);
            if (!ready && forward.src) {
                // On reprend la vignette déjà chargée : la photo s'affiche tout de suite, sans case vide.
                hero.dataset.vt = "1";
                hero.dataset.fade = "off";
                hero.src = forward.src;
            }
            // La photo ne vole vers la grande photo que si celle-ci est bien à l'écran. Sinon (photo sous
            // le titre, hors écran) la vignette s'agrandit et s'efface : jamais de plongeon vers le bas de l'écran.
            const box = hero.getBoundingClientRect();
            const shown = Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0);
            if (shown >= Math.min(box.height, window.innerHeight) * 0.45) flying(event.viewTransition, hero);
            else {
                // Photo hors écran : pas de vol (le nom posé par article.html dès la lecture de la photo est retiré).
                hero.style.viewTransitionName = "";
                document.documentElement.classList.add("vt-photo", "vt-zoom");
            }
            event.viewTransition.finished.finally(() => document.documentElement.classList.remove("vt-photo", "vt-zoom")).catch(() => {});
            return;
        }

        // Retour : la grande photo redevient la vignette de la carte d'où l'on venait.
        const back = readStore("lenvers-vt-back");
        if (!back) return;
        const card = [...document.querySelectorAll('a[href*="article.html?slug="]')].find((link) => {
            try { return new URL(link.href, location.href).searchParams.get("slug") === back.slug; } catch { return false; }
        });
        const thumb = card?.querySelector("img");
        if (thumb && thumb.complete && thumb.naturalWidth && inView(thumb)) flying(event.viewTransition, thumb);
    });

    // Sur la page article, au retour arrière : la photo (si elle est à l'écran) repart vers sa carte.
    window.addEventListener("pageswap", (event) => {
        if (!event.viewTransition || event.activation?.navigationType !== "traverse") return;
        const hero = document.getElementById("article-image");
        const slug = new URLSearchParams(location.search).get("slug");
        if (!hero || !slug || !hero.naturalWidth || !inView(hero)) return;
        const box = hero.getBoundingClientRect();
        const shown = Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0);
        if (shown < Math.min(box.height, window.innerHeight) * 0.45) return;
        hero.style.viewTransitionName = "article-photo";
        try { sessionStorage.setItem("lenvers-vt-back", JSON.stringify({ slug, at: Date.now() })); } catch { /* stockage indisponible */ }
    });
})();
