// Administration « Antenne » : alerte info, direct minute par minute, sondage de la semaine.
(() => {
    const view = document.querySelector('[data-view="antenne"]');
    if (!view) return;
    const $ = (id) => document.getElementById(id);
    const timeFormat = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
    const dateTimeFormat = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
    const setupNotice = $("antenne-setup");

    async function requestJson(url, options = {}) {
        const response = await fetch(url, { cache: "no-store", ...options });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || `La requête a échoué (${response.status}).`);
        return result;
    }
    const send = (url, method, body) => requestJson(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    const say = (element, message, tone = "info") => {
        element.textContent = message;
        element.classList.toggle("is-error", tone === "error");
    };
    // Migration manquante : un seul message clair en haut de la section.
    const showSetup = (message) => {
        if (!/migration/i.test(message)) return false;
        setupNotice.textContent = message;
        setupNotice.hidden = false;
        return true;
    };
    const counter = (input, output, max) => {
        const update = () => { output.textContent = `${input.value.length} / ${max}`; };
        input.addEventListener("input", update);
        update();
    };

    // ── Alerte info ──
    const breakingForm = $("breaking-form");
    const breakingText = $("breaking-text");
    const breakingLink = $("breaking-link");
    const breakingCurrent = $("breaking-current");
    const breakingRemove = $("breaking-remove");
    const breakingStatus = $("breaking-status");
    counter(breakingText, $("breaking-count"), 140);

    function showBreaking(breaking) {
        if (!breaking) {
            breakingCurrent.textContent = "Aucune alerte en cours.";
            breakingCurrent.classList.remove("is-on");
            breakingRemove.hidden = true;
            return;
        }
        breakingCurrent.textContent = `En ligne jusqu’à ${timeFormat.format(new Date(breaking.until)).replace(":", " h ")} : « ${breaking.text} »`;
        breakingCurrent.classList.add("is-on");
        breakingRemove.hidden = false;
    }

    function fillLinkChoices(liveEvents) {
        const keep = breakingLink.value;
        breakingLink.replaceChildren(new Option("Pas de lien", ""));
        const live = (liveEvents || []).filter((event) => event.status === "live");
        if (live.length) {
            const group = document.createElement("optgroup");
            group.label = "Direct en cours";
            live.forEach((event) => group.append(new Option(`Direct : ${event.title}`, `/legacy/direct.html?slug=${event.slug}`)));
            breakingLink.append(group);
        }
        const articles = (typeof homeArticles !== "undefined" ? homeArticles : []).filter((article) => article.isPublished !== false).slice(0, 25);
        if (articles.length) {
            const group = document.createElement("optgroup");
            group.label = "Articles récents";
            articles.forEach((article) => group.append(new Option(article.titre.slice(0, 90), `/legacy/article.html?slug=${article.slug}`)));
            breakingLink.append(group);
        }
        breakingLink.value = keep;
    }

    async function loadBreaking() {
        try {
            const { breaking } = await requestJson("/api/admin/breaking");
            showBreaking(breaking);
        } catch (error) {
            if (!showSetup(error.message)) say(breakingStatus, error.message, "error");
        }
    }

    breakingForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const notify = $("breaking-notify").checked;
        if (notify && !window.confirm("Envoyer aussi une notification sur les téléphones des lecteurs abonnés ?")) return;
        const button = $("breaking-send");
        button.disabled = true;
        say(breakingStatus, "Diffusion…");
        try {
            const result = await send("/api/admin/breaking", "PUT", {
                text: breakingText.value,
                url: breakingLink.value || null,
                hours: Number($("breaking-hours").value),
                notify
            });
            showBreaking(result.breaking);
            const pushNote = !result.push ? ""
                : result.push.error ? ` Notification : ${result.push.error}`
                : ` Notification envoyée à ${result.push.sent} appareil${result.push.sent > 1 ? "s" : ""}.`;
            say(breakingStatus, `Alerte en ligne (visible sous une minute).${pushNote}`, result.push?.error ? "error" : "info");
            breakingForm.reset();
            $("breaking-count").textContent = "0 / 140";
        } catch (error) {
            if (!showSetup(error.message)) say(breakingStatus, error.message, "error");
        } finally {
            button.disabled = false;
        }
    });

    breakingRemove.addEventListener("click", async () => {
        if (!window.confirm("Retirer l’alerte info du site ?")) return;
        breakingRemove.disabled = true;
        try {
            await send("/api/admin/breaking", "DELETE");
            showBreaking(null);
            say(breakingStatus, "Alerte retirée.");
        } catch (error) {
            say(breakingStatus, error.message, "error");
        } finally {
            breakingRemove.disabled = false;
        }
    });

    // ── Direct ──
    const liveSelect = $("live-select");
    const livePanel = $("live-panel");
    const livePosts = $("live-posts");
    const liveStatus = $("live-status");
    const liveText = $("live-post-text");
    const liveToggle = $("live-toggle");
    let liveEvents = [];
    let currentEvent = null;
    counter(liveText, $("live-post-count"), 2000);

    function renderPosts(posts) {
        if (!posts.length) {
            const empty = document.createElement("li");
            empty.className = "antenne-empty";
            empty.textContent = "Aucun message pour l’instant.";
            livePosts.replaceChildren(empty);
            return;
        }
        livePosts.replaceChildren(...posts.map((post) => {
            const item = document.createElement("li");
            item.className = `antenne-post${post.important ? " is-important" : ""}`;
            const time = document.createElement("time");
            time.textContent = timeFormat.format(new Date(post.createdAt)).replace(":", " h ");
            const text = document.createElement("p");
            text.textContent = post.body;
            const meta = document.createElement("span");
            meta.className = "antenne-post-meta";
            meta.textContent = [post.important ? "Important" : "", post.author || ""].filter(Boolean).join(" · ");
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "antenne-post-delete";
            remove.textContent = "Supprimer";
            remove.addEventListener("click", async () => {
                if (!window.confirm("Supprimer ce message du direct ?")) return;
                remove.disabled = true;
                try {
                    await send("/api/admin/live", "POST", { action: "delete-post", postId: post.id });
                    await loadLive(currentEvent?.id);
                } catch (error) {
                    say(liveStatus, error.message, "error");
                    remove.disabled = false;
                }
            });
            item.append(time, text, meta, remove);
            return item;
        }));
    }

    function renderLive(selectedId, posts) {
        liveSelect.replaceChildren(...liveEvents.map((event) =>
            new Option(`${event.status === "live" ? "● " : ""}${event.title}`, event.id)));
        liveSelect.hidden = liveEvents.length < 2;
        currentEvent = liveEvents.find((event) => event.id === selectedId) || null;
        livePanel.hidden = !currentEvent;
        $("live-new-wrap").open = !liveEvents.length;
        if (!currentEvent) return;
        liveSelect.value = currentEvent.id;
        const isLive = currentEvent.status === "live";
        $("live-admin-title").textContent = currentEvent.title;
        const state = $("live-admin-state");
        state.className = `live-state ${isLive ? "is-live" : "is-ended"}`;
        state.textContent = isLive ? "En direct" : "Terminé";
        $("live-view").href = `direct.html?slug=${encodeURIComponent(currentEvent.slug)}`;
        liveToggle.textContent = isLive ? "Terminer le direct" : "Rouvrir le direct";
        $("live-post-form").hidden = !isLive;
        renderPosts(posts);
        fillLinkChoices(liveEvents);
    }

    async function loadLive(eventId) {
        try {
            const result = await requestJson(`/api/admin/live${eventId ? `?event=${encodeURIComponent(eventId)}` : ""}`);
            liveEvents = result.events;
            renderLive(result.selectedId, result.posts);
        } catch (error) {
            if (!showSetup(error.message)) say(liveStatus, error.message, "error");
            fillLinkChoices([]);
        }
    }

    liveSelect.addEventListener("change", () => loadLive(liveSelect.value));

    $("live-create-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const notify = $("live-new-notify")?.checked === true;
        if (notify && !window.confirm("Envoyer aussi une notification sur les téléphones des lecteurs abonnés ?")) return;
        const button = event.submitter;
        if (button) button.disabled = true;
        try {
            const result = await send("/api/admin/live", "POST", {
                action: "create",
                title: $("live-new-title").value,
                description: $("live-new-desc").value,
                notify
            });
            event.target.reset();
            $("live-new-wrap").open = false;
            await loadLive(result.event.id);
            const pushNote = !result.push ? ""
                : result.push.error ? ` Notification : ${result.push.error}`
                : ` Notification envoyée à ${result.push.sent} appareil${result.push.sent > 1 ? "s" : ""}.`;
            say(liveStatus, `Direct ouvert : il apparaît sur le site sous une minute (pastille sur iPhone, bandeau ailleurs).${pushNote}`, result.push?.error ? "error" : "info");
            liveText.focus();
        } catch (error) {
            if (!showSetup(error.message)) say(liveStatus, error.message, "error");
        } finally {
            if (button) button.disabled = false;
        }
    });

    async function publishPost() {
        if (!currentEvent || !liveText.value.trim()) return;
        const button = $("live-post-send");
        button.disabled = true;
        try {
            await send("/api/admin/live", "POST", {
                action: "post",
                eventId: currentEvent.id,
                body: liveText.value,
                important: $("live-post-important").checked,
                author: $("live-post-author").value
            });
            liveText.value = "";
            $("live-post-count").textContent = "0 / 2000";
            $("live-post-important").checked = false;
            say(liveStatus, `Message publié à ${timeFormat.format(new Date()).replace(":", " h ")}.`);
            await loadLive(currentEvent.id);
            liveText.focus();
        } catch (error) {
            say(liveStatus, error.message, "error");
        } finally {
            button.disabled = false;
        }
    }

    $("live-post-form").addEventListener("submit", (event) => {
        event.preventDefault();
        publishPost();
    });
    liveText.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            publishPost();
        }
    });

    liveToggle.addEventListener("click", async () => {
        if (!currentEvent) return;
        const ending = currentEvent.status === "live";
        if (ending && !window.confirm("Terminer ce direct ? Le bandeau disparaîtra du site, la page reste consultable.")) return;
        liveToggle.disabled = true;
        try {
            await send("/api/admin/live", "POST", { action: ending ? "end" : "reopen", eventId: currentEvent.id });
            await loadLive(currentEvent.id);
            say(liveStatus, ending ? "Direct terminé." : "Direct rouvert.");
        } catch (error) {
            say(liveStatus, error.message, "error");
        } finally {
            liveToggle.disabled = false;
        }
    });

    $("live-delete").addEventListener("click", async () => {
        if (!currentEvent || !window.confirm(`Supprimer définitivement le direct « ${currentEvent.title} » et tous ses messages ?`)) return;
        try {
            await send("/api/admin/live", "POST", { action: "delete", eventId: currentEvent.id });
            await loadLive();
            say(liveStatus, "Direct supprimé.");
        } catch (error) {
            say(liveStatus, error.message, "error");
        }
    });

    // ── Sondage ──
    const pollCurrent = $("poll-current");
    const pollStatus = $("poll-status");

    function renderPolls(polls) {
        const active = polls.find((poll) => poll.is_active);
        $("poll-new-wrap").open = !active;
        if (!active) {
            const empty = document.createElement("p");
            empty.className = "admin-hint";
            empty.textContent = "Aucun sondage en cours : la section n’apparaît pas sur l’accueil.";
            pollCurrent.replaceChildren(empty);
            return;
        }
        const question = document.createElement("p");
        question.className = "antenne-poll-question";
        question.textContent = active.question;
        const list = document.createElement("ul");
        list.className = "antenne-poll-results";
        active.options.forEach((option, index) => {
            const share = active.total ? Math.round((active.counts[index] / active.total) * 100) : 0;
            const item = document.createElement("li");
            item.style.setProperty("--share", `${share}%`);
            const label = document.createElement("span");
            label.textContent = option;
            const value = document.createElement("strong");
            value.textContent = `${share} % · ${active.counts[index]}`;
            item.append(label, value);
            list.append(item);
        });
        const meta = document.createElement("p");
        meta.className = "admin-hint";
        meta.textContent = `${active.total} vote${active.total > 1 ? "s" : ""} · lancé le ${dateTimeFormat.format(new Date(active.created_at))}`;
        const close = document.createElement("button");
        close.type = "button";
        close.className = "admin-button is-secondary";
        close.textContent = "Clore le sondage";
        close.addEventListener("click", async () => {
            if (!window.confirm("Clore ce sondage ? Il disparaîtra de l’accueil.")) return;
            close.disabled = true;
            try {
                await send("/api/admin/poll", "PATCH", { id: active.id });
                say(pollStatus, "Sondage clos.");
                await loadPolls();
            } catch (error) {
                say(pollStatus, error.message, "error");
                close.disabled = false;
            }
        });
        const actions = document.createElement("div");
        actions.className = "admin-form-actions";
        actions.append(close);
        pollCurrent.replaceChildren(question, list, meta, actions);
    }

    async function loadPolls() {
        try {
            const { polls } = await requestJson("/api/admin/poll");
            renderPolls(polls);
        } catch (error) {
            if (!showSetup(error.message)) say(pollStatus, error.message, "error");
        }
    }

    $("poll-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const options = [1, 2, 3, 4].map((index) => $(`poll-option-${index}`).value.trim()).filter(Boolean);
        try {
            await send("/api/admin/poll", "POST", { question: $("poll-question").value, options });
            say(pollStatus, "Sondage lancé : il apparaît sur l’accueil.");
            $("poll-question").value = "";
            await loadPolls();
        } catch (error) {
            if (!showSetup(error.message)) say(pollStatus, error.message, "error");
        }
    });

    // ── Sortir à Lille : agenda des sorties ──
    const agendaList = $("agenda-list");
    const agendaStatus = $("agenda-status");
    // Champ « datetime-local » (heure de l'ordinateur) → date ISO complète.
    const localToIso = (value) => (value ? new Date(value).toISOString() : "");

    async function loadAgenda() {
        try {
            const { events } = await requestJson("/api/admin/agenda");
            agendaList.replaceChildren(...events.map((item) => {
                const li = document.createElement("li");
                const info = document.createElement("span");
                const when = document.createElement("strong");
                when.textContent = dateTimeFormat.format(new Date(item.starts_at));
                info.append(when, ` · ${item.category} · ${item.title} — ${item.place}, ${item.city}`);
                const remove = document.createElement("button");
                remove.type = "button";
                remove.className = "admin-button admin-button-ghost";
                remove.textContent = "Supprimer";
                remove.addEventListener("click", async () => {
                    if (!window.confirm(`Supprimer « ${item.title} » de l’agenda ?`)) return;
                    try {
                        await send("/api/admin/agenda", "DELETE", { id: item.id });
                        say(agendaStatus, "Sortie supprimée.");
                        await loadAgenda();
                    } catch (error) {
                        say(agendaStatus, error.message, "error");
                    }
                });
                li.append(info, remove);
                return li;
            }));
            if (!events.length) agendaList.replaceChildren(Object.assign(document.createElement("li"), { textContent: "Aucune sortie à venir pour l’instant." }));
        } catch (error) {
            if (!showSetup(error.message)) say(agendaStatus, error.message, "error");
        }
    }

    $("agenda-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        try {
            await send("/api/admin/agenda", "POST", {
                title: $("agenda-title").value,
                category: $("agenda-category").value,
                startsAt: localToIso($("agenda-start").value),
                endsAt: localToIso($("agenda-end").value),
                place: $("agenda-place").value,
                city: $("agenda-city").value,
                description: $("agenda-description").value,
                price: $("agenda-price").value,
                url: $("agenda-url").value,
                imageUrl: $("agenda-image").value
            });
            say(agendaStatus, "Sortie ajoutée : elle apparaît sur « Sortir à Lille ».");
            ["agenda-title", "agenda-start", "agenda-end", "agenda-place", "agenda-description", "agenda-price", "agenda-url", "agenda-image"]
                .forEach((id) => { $(id).value = ""; });
            await loadAgenda();
        } catch (error) {
            if (!showSetup(error.message)) say(agendaStatus, error.message, "error");
        }
    });

    // Chargement à la première ouverture de la section, puis à chaque retour dessus.
    let loadedOnce = false;
    const refresh = () => {
        if (view.hidden) return;
        loadedOnce = true;
        loadBreaking();
        loadLive(currentEvent?.id);
        loadPolls();
        loadAgenda();
    };
    new MutationObserver(refresh).observe(view, { attributes: true, attributeFilter: ["hidden"] });
    if (!view.hidden) refresh();
    window.addEventListener("load", () => { if (!loadedOnce) refresh(); });
})();
