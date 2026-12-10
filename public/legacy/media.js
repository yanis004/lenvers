// Podcasts et vidéos de la page d'accueil, publiés depuis l'administration.
(() => {
    const podcastSection = document.getElementById("podcast-section");
    const videosSection = document.getElementById("videos-section");
    if (!podcastSection && !videosSection) return;

    const formatTime = (seconds) => {
        if (!Number.isFinite(seconds) || seconds < 0) return "--:--";
        const total = Math.floor(seconds);
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = String(total % 60).padStart(2, "0");
        return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
    };

    function setupPodcast(episodes) {
        if (!podcastSection || !episodes.length) return;
        const audio = document.getElementById("podcast-audio");
        const play = document.getElementById("podcast-play");
        const title = document.getElementById("podcast-title");
        const meta = document.getElementById("podcast-meta");
        const description = document.getElementById("podcast-description");
        const seek = document.getElementById("podcast-seek");
        const current = document.getElementById("podcast-current");
        const duration = document.getElementById("podcast-duration");
        const list = document.getElementById("podcast-episodes");
        let active = null;

        const cover = document.getElementById("podcast-cover");
        function load(episode, autoplay) {
            active = episode;
            audio.src = episode.audioUrl;
            if (cover) {
                cover.hidden = !episode.imageUrl;
                if (episode.imageUrl) cover.src = episode.imageUrl;
            }
            title.textContent = episode.title;
            meta.textContent = `Le podcast${episode.durationLabel ? ` — ${episode.durationLabel}` : ""}`;
            description.textContent = episode.description || "";
            description.hidden = !episode.description;
            seek.value = 0;
            current.textContent = "0:00";
            duration.textContent = "--:--";
            list.querySelectorAll("button").forEach((button) => {
                button.setAttribute("aria-current", String(button.dataset.id === episode.id));
            });
            if (autoplay) audio.play().catch(() => {});
        }

        play.addEventListener("click", () => {
            if (audio.paused) {
                audio.play().catch((error) => {
                    console.error("Lecture du podcast impossible.", error);
                    description.hidden = false;
                    description.textContent = "Lecture impossible pour le moment. Réessaie dans un instant.";
                });
            } else {
                audio.pause();
            }
        });
        const syncPlaying = () => {
            const playing = !audio.paused && !audio.ended;
            podcastSection.classList.toggle("is-playing", playing);
            play.setAttribute("aria-label", playing ? "Mettre en pause" : "Écouter l’épisode");
        };
        audio.addEventListener("play", syncPlaying);
        audio.addEventListener("pause", syncPlaying);
        audio.addEventListener("ended", syncPlaying);
        audio.addEventListener("loadedmetadata", () => { duration.textContent = formatTime(audio.duration); });
        audio.addEventListener("timeupdate", () => {
            current.textContent = formatTime(audio.currentTime);
            if (Number.isFinite(audio.duration) && audio.duration > 0 && document.activeElement !== seek) {
                seek.value = (audio.currentTime / audio.duration) * 100;
            }
            seek.style.setProperty("--progress", `${seek.value}%`);
        });
        seek.addEventListener("input", () => {
            seek.style.setProperty("--progress", `${seek.value}%`);
            if (Number.isFinite(audio.duration)) audio.currentTime = (seek.value / 100) * audio.duration;
        });

        // Épisodes précédents
        list.replaceChildren(...episodes.slice(1).map((episode) => {
            const li = document.createElement("li");
            const button = document.createElement("button");
            button.type = "button";
            button.dataset.id = episode.id;
            const name = document.createElement("span");
            name.className = "podcast-episode-title";
            name.textContent = episode.title;
            const info = document.createElement("span");
            info.className = "podcast-episode-meta";
            info.textContent = [
                new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" }).format(new Date(episode.publishedAt)),
                episode.durationLabel
            ].filter(Boolean).join(" · ");
            button.append(name, info);
            button.addEventListener("click", () => load(episode, true));
            li.append(button);
            return li;
        }));
        list.hidden = episodes.length < 2;
        play.hidden = false;
        document.getElementById("podcast-player").hidden = false;
        podcastSection.classList.remove("is-empty");
        load(episodes[0], false);
    }

    // Vidéos « format court », façon stories : vignette verticale (9:16), compte « lenvers » en haut,
    // titre en bas sur un fondu sombre, aperçu muet au survol (ordinateur), lecture dans la carte.
    function setupVideos(videos) {
        if (!videosSection || !videos.length) return;
        const grid = document.getElementById("video-grid");
        grid.classList.add("shorts-track");
        const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches
            && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
            && navigator.connection?.saveData !== true;
        let playing = null;

        grid.replaceChildren(...videos.slice(0, 6).map((video) => {
            const card = document.createElement("article");
            card.className = "short-card";

            const frame = document.createElement("button");
            frame.type = "button";
            frame.className = "short-frame";
            frame.setAttribute("aria-label", `Lire la vidéo : ${video.title}`);
            if (video.thumbnail) {
                const img = document.createElement("img");
                img.src = video.thumbnail;
                img.alt = "";
                img.loading = "lazy";
                img.decoding = "async";
                // Miniature qui n'est pas au format vertical 9:16 : affichée en entier sur un fond flou
                // tiré d'elle-même, plutôt que recadrée (texte incrusté coupé sur les bords).
                img.addEventListener("load", () => {
                    const ratio = img.naturalWidth / img.naturalHeight;
                    if (!ratio || Math.abs(ratio - 9 / 16) < 0.05) return;
                    const fill = document.createElement("img");
                    fill.className = "short-fill";
                    fill.src = img.currentSrc || img.src;
                    fill.alt = "";
                    fill.setAttribute("aria-hidden", "true");
                    frame.classList.add("is-fitted");
                    frame.insertBefore(fill, img);
                }, { once: true });
                frame.append(img);
            } else if (video.fileUrl) {
                const still = document.createElement("video");
                still.src = `${video.fileUrl}#t=0.5`;
                still.muted = true;
                still.playsInline = true;
                still.preload = "metadata";
                still.setAttribute("aria-hidden", "true");
                still.tabIndex = -1;
                frame.append(still);
            } else {
                frame.classList.add("is-plain");
            }

            // Durée en haut à droite.
            const head = document.createElement("span");
            head.className = "short-head";
            if (video.durationLabel) {
                const duration = document.createElement("span");
                duration.className = "short-duration";
                duration.textContent = video.durationLabel;
                head.append(duration);
            }

            const play = document.createElement("span");
            play.className = "short-play";
            play.setAttribute("aria-hidden", "true");

            // Titre dans la vignette, en bas.
            const caption = document.createElement("span");
            caption.className = "short-caption";
            const title = document.createElement("span");
            title.className = "short-title";
            title.textContent = video.title;
            caption.append(title);

            frame.append(head, play, caption);
            card.append(frame);

            // Aperçu muet au survol (vidéos de la rédaction, sur ordinateur).
            if (canHover && video.fileUrl) {
                let preview = null;
                frame.addEventListener("pointerenter", () => {
                    if (frame.classList.contains("is-playing") || preview) return;
                    preview = document.createElement("video");
                    preview.className = "short-preview";
                    preview.src = video.fileUrl;
                    preview.muted = true;
                    preview.loop = true;
                    preview.playsInline = true;
                    preview.preload = "auto";
                    preview.setAttribute("aria-hidden", "true");
                    preview.tabIndex = -1;
                    const show = () => preview?.classList.add("is-on");
                    ["playing", "loadeddata", "timeupdate"].forEach((type) => preview.addEventListener(type, show, { once: true }));
                    frame.insertBefore(preview, head);
                    preview.play().catch(() => {});
                });
                frame.addEventListener("pointerleave", () => {
                    preview?.remove();
                    preview = null;
                });
            }

            // Lecture avec le son, dans la carte.
            frame.addEventListener("click", () => {
                if (playing) playing.pause();
                const holder = document.createElement("div");
                holder.className = "short-frame is-playing";
                if (video.fileUrl) {
                    const media = document.createElement("video");
                    media.src = video.fileUrl;
                    media.controls = true;
                    media.autoplay = true;
                    media.playsInline = true;
                    media.preload = "auto";
                    if (video.thumbnail) media.poster = video.thumbnail;
                    media.setAttribute("aria-label", video.title);
                    media.addEventListener("play", () => {
                        if (playing && playing !== media) playing.pause();
                        playing = media;
                    });
                    holder.append(media);
                    frame.replaceWith(holder);
                    media.play().catch(() => { /* lecture via les contrôles */ });
                    playing = media;
                    return;
                }
                const iframe = document.createElement("iframe");
                iframe.src = `${video.embedUrl}?autoplay=1&rel=0`;
                iframe.title = video.title;
                iframe.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
                iframe.allowFullscreen = true;
                frame.replaceWith(holder);
                playing = null;
                // Lecteur YouTube/Vimeo : seulement avec l'accord du lecteur (consent.js) ; sinon encart
                // « Afficher ce contenu », ou simple lien si le module de consentement manque.
                const consent = window.lenversConsent;
                if (consent?.gate) {
                    holder.classList.add("is-gated");
                    consent.gate(holder, video.provider, () => {
                        holder.classList.remove("is-gated");
                        holder.append(iframe);
                    }, video.videoUrl);
                } else if (video.videoUrl) {
                    const open = document.createElement("a");
                    open.className = "text-link";
                    open.href = video.videoUrl;
                    open.target = "_blank";
                    open.rel = "noopener";
                    open.textContent = "Voir la vidéo ↗";
                    holder.append(open);
                }
            }, { once: true });
            return card;
        }));
    }

    fetch("/api/media", { cache: "no-store" })
        .then((response) => response.json())
        .then((result) => {
            setupPodcast(Array.isArray(result.podcasts) ? result.podcasts : []);
            setupVideos(Array.isArray(result.videos) ? result.videos : []);
        })
        .catch((error) => console.warn("Podcasts et vidéos indisponibles.", error));
})();
