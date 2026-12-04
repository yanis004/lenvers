// Page « En direct » : messages de la rédaction, du plus récent au plus ancien,
// mis à jour automatiquement toutes les 20 secondes tant que le direct est en cours.
(() => {
    const feed = document.getElementById("live-feed");
    const titleEl = document.getElementById("live-title");
    const deckEl = document.getElementById("live-deck");
    const stateEl = document.getElementById("live-state");
    const metaEl = document.getElementById("live-meta");
    const newButton = document.getElementById("live-new");
    if (!feed || !titleEl) return;

    const params = new URLSearchParams(window.location.search);
    let slug = params.get("slug") || "";
    let event = null;
    let latest = "";
    let pending = [];
    let timer = 0;
    let lastCheck = 0;
    const known = new Set();
    const timeFormat = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
    const dayFormat = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });
    const dayKeyFormat = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" });
    const dayKey = (iso) => dayKeyFormat.format(new Date(iso));

    // Texte avec liens « [mots](https://…) » et retours à la ligne, sans jamais injecter d'HTML.
    function appendRich(parent, text) {
        String(text).split(/\n{2,}/).forEach((block) => {
            const paragraph = document.createElement("p");
            const pattern = /\[([^\]\n]{1,300})\]\((https?:\/\/[^\s)]+)\)/g;
            let last = 0;
            const lines = (chunk) => chunk.split("\n").forEach((line, index) => {
                if (index) paragraph.append(document.createElement("br"));
                paragraph.append(line);
            });
            for (const match of block.matchAll(pattern)) {
                if (match.index > last) lines(block.slice(last, match.index));
                const link = document.createElement("a");
                link.href = match[2];
                link.textContent = match[1];
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                paragraph.append(link);
                last = match.index + match[0].length;
            }
            if (last < block.length) lines(block.slice(last));
            parent.append(paragraph);
        });
    }

    function createPost(post) {
        const item = document.createElement("li");
        item.className = `live-post${post.important ? " is-important" : ""}`;
        item.dataset.id = post.id;
        item.dataset.day = dayKey(post.createdAt);
        const time = document.createElement("time");
        time.className = "live-time";
        time.dateTime = post.createdAt;
        time.textContent = timeFormat.format(new Date(post.createdAt)).replace(":", " h ");
        const body = document.createElement("div");
        body.className = "live-body";
        if (post.important) {
            const flag = document.createElement("span");
            flag.className = "live-flag";
            flag.textContent = "Important";
            body.append(flag);
        }
        appendRich(body, post.body);
        if (post.author) {
            const author = document.createElement("p");
            author.className = "live-author";
            author.textContent = post.author;
            body.append(author);
        }
        item.append(time, body);
        return item;
    }

    // Séparateurs de jour (« mardi 24 novembre ») quand le direct dure plusieurs jours.
    function refreshDays() {
        feed.querySelectorAll(".live-day").forEach((node) => node.remove());
        let previous = "";
        feed.querySelectorAll(".live-post").forEach((post) => {
            if (post.dataset.day !== previous && previous) {
                const day = document.createElement("li");
                day.className = "live-day";
                day.setAttribute("aria-hidden", "true");
                day.textContent = dayFormat.format(new Date(`${post.dataset.day}T12:00:00`));
                post.before(day);
            }
            previous = post.dataset.day;
        });
    }

    function renderHeader() {
        document.title = `${event.status === "live" ? "En direct" : "Direct terminé"} · ${event.title} — L’envers`;
        titleEl.textContent = event.title;
        deckEl.textContent = event.description;
        deckEl.hidden = !event.description;
        stateEl.hidden = false;
        stateEl.className = `live-state ${event.status === "live" ? "is-live" : "is-ended"}`;
        stateEl.textContent = event.status === "live" ? "En direct" : "Direct terminé";
        updateMeta();
    }

    function updateMeta() {
        if (!event) return;
        const count = feed.querySelectorAll(".live-post").length;
        const parts = [`${count} message${count > 1 ? "s" : ""}`];
        if (event.status === "live" && lastCheck) parts.push(`actualisé à ${timeFormat.format(new Date(lastCheck)).replace(":", " h ")}`);
        if (event.status === "ended" && event.endedAt) parts.push(`terminé à ${timeFormat.format(new Date(event.endedAt)).replace(":", " h ")}`);
        metaEl.textContent = parts.join(" · ");
    }

    function showPending() {
        if (!pending.length) return;
        // Insérés tout en haut ; la page ne saute pas si on est en train de lire plus bas.
        const before = document.documentElement.scrollHeight;
        pending.slice().reverse().forEach((post) => {
            const item = createPost(post);
            item.classList.add("is-new");
            feed.prepend(item);
        });
        pending = [];
        newButton.hidden = true;
        if (window.scrollY > 300) window.scrollBy(0, document.documentElement.scrollHeight - before);
        refreshDays();
        updateMeta();
    }

    newButton.addEventListener("click", () => {
        showPending();
        feed.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    async function load(first = false) {
        const query = new URLSearchParams();
        if (slug) query.set("slug", slug);
        if (!first && latest) query.set("since", latest);
        const response = await fetch(`/api/live?${query}`, { cache: "no-store" });
        const result = await response.json().catch(() => ({}));
        if (!response.ok && response.status !== 404) throw new Error(result.error || "Direct indisponible.");
        if (!result.event) return null;
        event = result.event;
        if (!slug) {
            slug = event.slug;
            history.replaceState(null, "", `direct.html?slug=${encodeURIComponent(slug)}`);
        }
        lastCheck = Date.now();
        const fresh = (result.posts || []).filter((post) => !known.has(post.id));
        fresh.forEach((post) => known.add(post.id));
        if (result.posts?.length) latest = result.posts[0].createdAt > latest ? result.posts[0].createdAt : latest;
        // Messages supprimés par la rédaction : retirés aussi chez le lecteur.
        if (Array.isArray(result.ids)) {
            const alive = new Set(result.ids);
            feed.querySelectorAll(".live-post").forEach((node) => {
                if (!alive.has(node.dataset.id)) node.remove();
            });
        }
        if (first) {
            feed.replaceChildren(...fresh.map(createPost));
            refreshDays();
        } else if (fresh.length) {
            pending = [...fresh, ...pending];
            if (window.scrollY < 300) showPending();
            else {
                newButton.textContent = `${pending.length} nouveau${pending.length > 1 ? "x" : ""} message${pending.length > 1 ? "s" : ""} ↑`;
                newButton.hidden = false;
            }
        }
        renderHeader();
        return event;
    }

    function schedule() {
        window.clearTimeout(timer);
        if (!event || event.status !== "live") return;
        timer = window.setTimeout(async () => {
            if (document.visibilityState === "visible") {
                try { await load(false); } catch { /* nouvel essai au prochain passage */ }
            }
            schedule();
        }, 20000);
    }

    document.addEventListener("visibilitychange", async () => {
        if (document.visibilityState === "visible" && event?.status === "live" && Date.now() - lastCheck > 15000) {
            try { await load(false); } catch { /* idem */ }
        }
    });

    load(true)
        .then((loaded) => {
            if (!loaded) {
                titleEl.textContent = slug ? "Ce direct n’existe pas ou a été retiré." : "Aucun direct en cours pour le moment.";
                metaEl.textContent = "";
                const empty = document.createElement("li");
                empty.className = "live-empty";
                const link = document.createElement("a");
                link.href = "index.html";
                link.className = "link-arrow";
                link.textContent = "Revenir à l’accueil →";
                empty.append(link);
                feed.replaceChildren(empty);
                return;
            }
            if (!feed.children.length) {
                const empty = document.createElement("li");
                empty.className = "live-empty";
                empty.textContent = "Le direct commence : les premiers messages arrivent.";
                feed.append(empty);
            }
            schedule();
        })
        .catch((error) => {
            titleEl.textContent = "Le direct est momentanément indisponible.";
            metaEl.textContent = error.message === "Failed to fetch" ? "Vérifie ta connexion internet." : "";
        });
})();
