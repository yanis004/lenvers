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

    function setupVideos(videos) {
        if (!videosSection || !videos.length) return;
        const grid = document.getElementById("video-grid");
        grid.replaceChildren(...videos.slice(0, 3).map((video) => {
            const card = document.createElement("button");
            card.type = "button";
            card.className = "video-card";
            card.setAttribute("aria-label", `Lire la vidéo : ${video.title}`);
            const bg = document.createElement("div");
            bg.className = "video-bg";
            if (video.thumbnail) {
                const img = document.createElement("img");
                img.src = video.thumbnail;
                img.alt = "";
                img.loading = "lazy";
                bg.append(img);
            } else if (video.fileUrl) {
                // Vidéo de la rédaction sans couverture : la première image sert d'aperçu.
                const still = document.createElement("video");
                still.src = `${video.fileUrl}#t=0.5`;
                still.muted = true;
                still.playsInline = true;
                still.preload = "metadata";
                still.setAttribute("aria-hidden", "true");
                still.tabIndex = -1;
                bg.append(still);
            } else {
                bg.classList.add("is-plain");
            }
            const badge = document.createElement("span");
            badge.className = "video-badge";
            badge.textContent = video.provider === "vimeo" ? "Vimeo" : video.provider === "file" ? "L’envers" : "Vidéo";
            const center = document.createElement("span");
            center.className = "video-play-center";
            center.setAttribute("aria-hidden", "true");
            center.append(Object.assign(document.createElement("span"), { className: "triangle" }));
            const content = document.createElement("div");
            content.className = "video-content";
            const metaLine = document.createElement("p");
            metaLine.className = "video-meta";
            metaLine.textContent = video.description ? video.description.slice(0, 90) : "À regarder";
            const heading = document.createElement("h3");
            heading.textContent = video.title;
            const action = document.createElement("span");
            action.className = "video-action";
            action.textContent = "Lire la vidéo ▶";
            content.append(metaLine, heading, action);
            card.append(bg, badge, center, content);

            // La vidéo se lance sur place, dans la carte.
            card.addEventListener("click", () => {
                const player = document.createElement("div");
                player.className = "video-card is-playing";
                if (video.fileUrl) {
                    // Vidéo de la rédaction (souvent verticale) : le lecteur garde la taille de la carte,
                    // la vidéo s'affiche entière et la vignette floutée remplit les côtés.
                    player.classList.add("is-file");
                    player.style.height = `${card.offsetHeight}px`;
                    if (video.thumbnail) player.style.setProperty("--video-poster", `url("${video.thumbnail.replace(/"/g, "%22")}")`);
                    const media = document.createElement("video");
                    media.src = video.fileUrl;
                    media.controls = true;
                    media.autoplay = true;
                    media.playsInline = true;
                    media.preload = "auto";
                    if (video.thumbnail) media.poster = video.thumbnail;
                    media.setAttribute("aria-label", video.title);
                    player.append(media);
                    card.replaceWith(player);
                    media.play().catch(() => { /* lecture lancée par l'utilisateur via les contrôles */ });
                    return;
                }
                const frame = document.createElement("iframe");
                frame.src = `${video.embedUrl}?autoplay=1&rel=0`;
                frame.title = video.title;
                frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
                frame.allowFullscreen = true;
                frame.loading = "lazy";
                player.append(frame);
                card.replaceWith(player);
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
