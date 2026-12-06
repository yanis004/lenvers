// Radio en direct : mini-lecteur collé en bas de toutes les pages du site.
// Fermé, c'est une pastille « Radio » ; ouvert, une barre de lecture.
// Le site recharge la page à chaque lien : la station et l'état de lecture sont
// mémorisés pour relancer la radio sur la page suivante (si le navigateur l'autorise).
(() => {
    const PREFS_KEY = "lenvers.radio";
    const PLAYING_KEY = "lenvers.radio.playing";
    const readPrefs = () => {
        try { return JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") || {}; } catch { return {}; }
    };
    const savePrefs = (patch) => {
        try { localStorage.setItem(PREFS_KEY, JSON.stringify({ ...readPrefs(), ...patch })); } catch { /* stockage indisponible */ }
    };
    const setPlayingFlag = (on) => {
        try { on ? sessionStorage.setItem(PLAYING_KEY, "1") : sessionStorage.removeItem(PLAYING_KEY); } catch { /* idem */ }
    };
    const wasPlaying = () => {
        try { return sessionStorage.getItem(PLAYING_KEY) === "1"; } catch { return false; }
    };

    // ── Écoute continue ──
    // Une page qui change coupe forcément le son. Pendant l'écoute, la page suivante s'ouvre donc
    // dans un cadre plein écran, et le lecteur reste en place dans la fenêtre principale.
    const insideShell = (() => {
        try {
            return window.top !== window && window.top.__lenversRadioShell === true;
        } catch {
            return false;
        }
    })();
    if (insideShell) {
        document.documentElement.classList.add("in-radio-shell");
        // Liens qui sortent du site public (administration, connexion) : ouverts en pleine page.
        document.addEventListener("click", (event) => {
            const link = event.target.closest?.("a[href]");
            if (!link || event.defaultPrevented || link.target === "_blank") return;
            let url;
            try { url = new URL(link.href, location.href); } catch { return; }
            if (url.origin !== location.origin) return;
            if (!url.pathname.startsWith("/legacy/") || /admin/i.test(url.pathname)) {
                event.preventDefault();
                window.top.location.href = url.href;
            }
        });
        window.lenversGo = (url) => { location.href = url; };
        try { window.top.__lenversRadioFrameReady?.(); } catch { /* fenêtre principale fermée */ }
        return;
    }
    window.__lenversRadioShell = false;

    const dock = document.createElement("div");
    dock.className = "radio-dock";
    dock.innerHTML = `
        <button class="radio-pill" type="button" aria-expanded="false" aria-controls="radio-bar">
            <span class="radio-pill-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10a8 8 0 0 1 16 0"/><path d="M7.5 10a4.5 4.5 0 0 1 9 0"/><circle cx="12" cy="10" r="1.2" fill="currentColor"/><path d="M12 11.5V20"/><path d="M9 20h6"/></svg></span>
            <span>Radio</span><span class="radio-pill-live" aria-hidden="true"></span>
        </button>
        <section class="radio-bar" id="radio-bar" aria-label="Radio en direct" hidden>
            <button class="radio-play" type="button" aria-label="Écouter la radio">
                <span class="radio-play-icon" aria-hidden="true"></span>
                <span class="radio-pause-icon" aria-hidden="true"></span>
                <span class="radio-spinner" aria-hidden="true"></span>
            </button>
            <div class="radio-now">
                <span class="radio-live"><span class="radio-live-dot" aria-hidden="true"></span>En direct</span>
                <span class="radio-station-name">Radio</span>
            </div>
            <span class="radio-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
            <label class="radio-select-wrap">
                <span class="radio-visually-hidden">Choisir la station</span>
                <select class="radio-select" name="radio-station"></select>
            </label>
            <label class="radio-volume-wrap">
                <span class="radio-visually-hidden">Volume</span>
                <input class="radio-volume" name="radio-volume" type="range" min="0" max="1" step="0.05">
            </label>
            <button class="radio-close" type="button" aria-label="Fermer la radio">×</button>
            <p class="radio-status" role="status" aria-live="polite"></p>
        </section>
        <audio class="radio-audio" preload="none"></audio>`;
    document.body.append(dock);

    const pill = dock.querySelector(".radio-pill");
    const bar = dock.querySelector(".radio-bar");
    const play = dock.querySelector(".radio-play");
    const nameLabel = dock.querySelector(".radio-station-name");
    const now = dock.querySelector(".radio-now");
    const mobileMedia = window.matchMedia("(max-width: 800px)");
    // Tiroir : on l'ouvre et on le ferme en touchant le nom de la station.
    const toggleExpanded = (open) => {
        bar.classList.toggle("is-expanded", open ?? !bar.classList.contains("is-expanded"));
        syncOffset();
    };
    if (now) {
        now.setAttribute("role", "button");
        now.setAttribute("tabindex", "0");
        now.setAttribute("aria-label", "Choisir une station, régler le volume");
        now.addEventListener("click", () => { if (mobileMedia.matches) toggleExpanded(); });
        now.addEventListener("keydown", (event) => { if (mobileMedia.matches && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); toggleExpanded(); } });
    }
    // Repasser sur PC referme le tiroir : les deux commandes restent toujours visibles.
    mobileMedia.addEventListener("change", (event) => { if (!event.matches) bar.classList.remove("is-expanded"); });
    const select = dock.querySelector(".radio-select");
    const volume = dock.querySelector(".radio-volume");
    const close = dock.querySelector(".radio-close");
    const status = dock.querySelector(".radio-status");
    const audio = dock.querySelector(".radio-audio");
    let stations = [];
    let current = null;

    const setStatus = (text) => { status.textContent = text; dock.classList.toggle("has-status", Boolean(text)); };
    let frame = null;
    const syncOffset = () => {
        const open = !bar.hidden;
        const height = open ? `${bar.offsetHeight}px` : "0px";
        document.documentElement.classList.toggle("radio-open", open);
        document.documentElement.style.setProperty("--radio-height", height);
        // La page affichée dans le cadre laisse aussi la place au lecteur.
        try {
            const inner = frame?.contentDocument?.documentElement;
            if (inner) {
                inner.classList.toggle("radio-open", open);
                inner.style.setProperty("--radio-height", height);
            }
        } catch { /* page en cours de chargement */ }
    };
    const isPlaying = () => dock.classList.contains("is-playing") || dock.classList.contains("is-loading");

    // Commande de la radio pour l'onglet « Radio » de la barre du bas (téléphone), y compris depuis
    // la page affichée dans le cadre pendant l'écoute continue.
    const notify = () => {
        const detail = { available: !dock.hidden && stations.length > 0, open: !bar.hidden, playing: isPlaying() };
        [window, frame?.contentWindow].forEach((target) => {
            try { target?.dispatchEvent(new CustomEvent("lenvers:radio-state", { detail })); } catch { /* page en chargement */ }
        });
    };
    window.__lenversRadio = {
        state: () => ({ available: !dock.hidden && stations.length > 0, open: !bar.hidden, playing: isPlaying() }),
        // Fermée : ouvre le lecteur et lance l'écoute. Ouverte : lecture / pause.
        activate: () => (bar.hidden ? pill.click() : play.click())
    };
    new MutationObserver(notify).observe(dock, { attributes: true, attributeFilter: ["class", "hidden"] });
    new MutationObserver(notify).observe(bar, { attributes: true, attributeFilter: ["hidden"] });

    // Bascule en écoute continue : le contenu de la page est remplacé par un cadre plein écran
    // qui affiche la page demandée ; le lecteur (et le son) restent dans cette fenêtre.
    function enterShell(url) {
        frame = document.createElement("iframe");
        frame.className = "radio-shell-frame";
        frame.title = "L’envers";
        frame.allow = "fullscreen; clipboard-write; web-share; autoplay; geolocation";
        window.__lenversRadioShell = true;
        window.__lenversRadioFrameReady = syncOffset;
        document.documentElement.classList.add("radio-shell");
        history.pushState({ lenversShell: true }, "", url);
        [...document.body.children].forEach((node) => {
            if (node !== dock && node.tagName !== "SCRIPT") node.remove();
        });
        document.body.prepend(frame);
        frame.addEventListener("load", () => {
            try {
                const inner = frame.contentWindow;
                if (inner.location.href === "about:blank") return;
                // L'adresse et le titre de l'onglet suivent la page affichée (partage, favoris, rechargement).
                history.replaceState(history.state, "", inner.location.href);
                document.title = inner.document.title;
                if (inner.document.documentElement.dataset.theme) {
                    document.documentElement.dataset.theme = inner.document.documentElement.dataset.theme;
                }
            } catch { /* page d'un autre site : impossible ici, les liens externes s'ouvrent à part */ }
            syncOffset();
            notify();
        });
        frame.src = url;
    }

    // Retour arrière jusqu'à la page de départ : le cadre la réaffiche.
    window.addEventListener("popstate", () => {
        if (!frame) return;
        try {
            if (frame.contentWindow.location.href !== location.href) frame.contentWindow.location.replace(location.href);
        } catch {
            location.reload();
        }
    });

    // Navigation demandée par le site (recherche, glissement vers l'article suivant…).
    const keepsRadio = (url) => url.origin === location.origin && url.pathname.startsWith("/legacy/") && !/admin/i.test(url.pathname);
    window.lenversGo = (target) => {
        let url;
        try { url = new URL(target, location.href); } catch { location.href = target; return; }
        if (isPlaying() && !frame && keepsRadio(url)) enterShell(url.href);
        else location.href = url.href;
    };

    // Clic sur un lien du site pendant l'écoute : on garde le son.
    document.addEventListener("click", (event) => {
        if (frame || !isPlaying() || event.defaultPrevented || event.button !== 0
            || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = event.target.closest?.("a[href]");
        if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
        let url;
        try { url = new URL(link.href, location.href); } catch { return; }
        if (!keepsRadio(url)) return;
        if (url.pathname === location.pathname && url.search === location.search) return; // ancre sur la même page
        event.preventDefault();
        enterShell(url.href);
    });

    function setOpen(open) {
        bar.hidden = !open;
        pill.hidden = open;
        pill.setAttribute("aria-expanded", String(open));
        savePrefs({ open });
        syncOffset();
    }

    function selectStation(station) {
        current = station;
        nameLabel.textContent = station.name;
        select.value = station.id;
        savePrefs({ stationId: station.id });
        if ("mediaSession" in navigator && "MediaMetadata" in window) {
            navigator.mediaSession.metadata = new MediaMetadata({ title: station.name, artist: "En direct", album: "Radio · L’envers" });
        }
    }

    async function start() {
        if (!current) return;
        dock.classList.remove("needs-resume");
        dock.classList.add("is-loading");
        setStatus("");
        // Un flux en direct se relance depuis le direct (pas depuis le tampon).
        audio.src = current.streamUrl;
        try {
            await audio.play();
            setPlayingFlag(true);
        } catch (error) {
            dock.classList.remove("is-loading");
            if (error?.name === "NotAllowedError") {
                dock.classList.add("needs-resume");
                setStatus("Touchez ▶ pour reprendre l’écoute.");
            } else {
                setStatus("Flux indisponible pour le moment. Essaie une autre station.");
            }
            setPlayingFlag(false);
        }
    }

    function stop() {
        audio.pause();
        // Coupe le téléchargement du flux (économie de données mobiles).
        audio.removeAttribute("src");
        audio.load();
        setPlayingFlag(false);
        dock.classList.remove("is-playing", "is-loading");
    }

    play.addEventListener("click", () => (dock.classList.contains("is-playing") || dock.classList.contains("is-loading") ? stop() : start()));
    pill.addEventListener("click", () => {
        setOpen(true);
        start();
        play.focus();
    });
    close.addEventListener("click", () => {
        stop();
        setStatus("");
        setOpen(false);
        if (frame) {
            let current = location.href;
            try { current = frame.contentWindow.location.href; } catch { /* adresse de la fenêtre */ }
            location.replace(current);
            return;
        }
        pill.focus();
    });
    select.addEventListener("change", () => {
        const station = stations.find((item) => item.id === select.value);
        if (!station) return;
        const playing = dock.classList.contains("is-playing") || dock.classList.contains("is-loading");
        selectStation(station);
        if (playing) start();
    });
    volume.addEventListener("input", () => {
        audio.volume = Number(volume.value);
        savePrefs({ volume: audio.volume });
    });

    audio.addEventListener("playing", () => {
        dock.classList.add("is-playing");
        dock.classList.remove("is-loading");
        play.setAttribute("aria-label", "Mettre la radio en pause");
        setStatus("");
    });
    audio.addEventListener("waiting", () => dock.classList.add("is-loading"));
    audio.addEventListener("pause", () => {
        dock.classList.remove("is-playing");
        play.setAttribute("aria-label", "Écouter la radio");
    });
    audio.addEventListener("error", () => {
        if (!audio.getAttribute("src")) return; // arrêt volontaire
        dock.classList.remove("is-playing", "is-loading");
        setPlayingFlag(false);
        setStatus("Flux indisponible pour le moment. Essaie une autre station.");
    });

    if ("mediaSession" in navigator) {
        navigator.mediaSession.setActionHandler("play", () => start());
        navigator.mediaSession.setActionHandler("pause", () => stop());
        navigator.mediaSession.setActionHandler("stop", () => stop());
    }
    window.addEventListener("resize", syncOffset);

    // Un repère de « radio prête » : au premier affichage, pas d'animation qui saute.
    // Elle ne jouera qu'à partir de la première ouverture volontaire.
    const markReady = () => { requestAnimationFrame(() => dock.classList.add("radio-ready")); };
    if (document.readyState === "complete") markReady();
    else window.addEventListener("load", markReady, { once: true });

    fetch("/api/radio")
        .then((response) => response.json())
        .then((result) => {
            stations = Array.isArray(result.stations) ? result.stations : [];
            if (!stations.length) {
                dock.hidden = true;
                return;
            }
            select.replaceChildren(...stations.map((station) => new Option(station.name, station.id)));
            const prefs = readPrefs();
            selectStation(stations.find((station) => station.id === prefs.stationId) || stations[0]);
            const savedVolume = Number(prefs.volume);
            audio.volume = Number.isFinite(savedVolume) ? Math.min(1, Math.max(0, savedVolume)) : 0.8;
            volume.value = String(audio.volume);
            notify();
            if (prefs.open) setOpen(true);
            // La radio jouait sur la page précédente : on tente de la relancer.
            if (prefs.open && wasPlaying()) start();
        })
        .catch(() => { dock.hidden = true; });
})();
