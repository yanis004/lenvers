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
                <select class="radio-select"></select>
            </label>
            <label class="radio-volume-wrap">
                <span class="radio-visually-hidden">Volume</span>
                <input class="radio-volume" type="range" min="0" max="1" step="0.05">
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
    const select = dock.querySelector(".radio-select");
    const volume = dock.querySelector(".radio-volume");
    const close = dock.querySelector(".radio-close");
    const status = dock.querySelector(".radio-status");
    const audio = dock.querySelector(".radio-audio");
    let stations = [];
    let current = null;

    const setStatus = (text) => { status.textContent = text; dock.classList.toggle("has-status", Boolean(text)); };
    const syncOffset = () => {
        const open = !bar.hidden;
        document.documentElement.classList.toggle("radio-open", open);
        document.documentElement.style.setProperty("--radio-height", open ? `${bar.offsetHeight}px` : "0px");
    };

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
            if (prefs.open) setOpen(true);
            // La radio jouait sur la page précédente : on tente de la relancer.
            if (prefs.open && wasPlaying()) start();
        })
        .catch(() => { dock.hidden = true; });
})();
