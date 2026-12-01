// « Sortir à Lille » : agenda des sorties saisies par la rédaction (administration → Antenne).
// Page complète (sortir.html, #agenda-page) et bloc de l'accueil (#agenda-home, 7 prochains jours).
(() => {
    "use strict";
    const page = document.getElementById("agenda-page");
    const home = document.getElementById("agenda-home");
    if (!page && !home) return;

    const TZ = "Europe/Paris";
    const dayKey = (date) => new Intl.DateTimeFormat("fr-CA", { timeZone: TZ }).format(date);
    const fmt = (options) => new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, ...options });
    const timeOf = fmt({ hour: "2-digit", minute: "2-digit" });
    const dayName = fmt({ weekday: "long", day: "numeric", month: "long" });
    const shortDay = fmt({ weekday: "short" });
    const dayNumber = fmt({ day: "numeric" });
    const monthName = fmt({ month: "short" });
    const make = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    };
    const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
    const hour = (date) => timeOf.format(date).replace(":", " h ").replace(" h 00", " h");

    const label = (date) => {
        const today = dayKey(new Date());
        const tomorrow = dayKey(new Date(Date.now() + 86400000));
        const key = dayKey(date);
        if (key === today) return "Aujourd’hui";
        if (key === tomorrow) return "Demain";
        return capital(dayName.format(date));
    };

    // Fichier .ics : ajoute la sortie à l'agenda du téléphone ou de l'ordinateur.
    const icsDate = (date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const icsText = (text) => String(text || "").replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");
    function downloadIcs(event) {
        const start = new Date(event.starts_at);
        const end = event.ends_at ? new Date(event.ends_at) : new Date(start.getTime() + 2 * 3600000);
        const lines = [
            "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//L'envers//Sortir à Lille//FR", "BEGIN:VEVENT",
            `UID:${event.id}@lenvers`, `DTSTAMP:${icsDate(new Date())}`, `DTSTART:${icsDate(start)}`, `DTEND:${icsDate(end)}`,
            `SUMMARY:${icsText(event.title)}`, `LOCATION:${icsText(`${event.place}, ${event.city}`)}`,
            event.description ? `DESCRIPTION:${icsText(event.description)}` : "",
            event.url ? `URL:${event.url}` : "",
            "END:VEVENT", "END:VCALENDAR"
        ].filter(Boolean);
        const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
        const link = make("a");
        link.href = URL.createObjectURL(blob);
        link.download = `${event.title.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 50)}.ics`;
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(link.href), 4000);
        window.lenversHaptic?.(10);
    }

    function card(event, compact = false) {
        const start = new Date(event.starts_at);
        const item = make("article", compact ? "agenda-card is-compact" : "agenda-card");
        const date = make("div", "agenda-date");
        date.setAttribute("aria-hidden", "true");
        date.append(make("span", "agenda-date-day", shortDay.format(start).replace(".", "")),
            make("span", "agenda-date-num", dayNumber.format(start)),
            make("span", "agenda-date-month", monthName.format(start).replace(".", "")));
        const body = make("div", "agenda-body");
        const meta = make("p", "agenda-meta");
        meta.append(make("span", "agenda-tag", event.category));
        if (event.price) meta.append(make("span", "agenda-price", event.price));
        const title = make("h3", "agenda-title");
        if (event.url) {
            const link = make("a", "", event.title);
            link.href = event.url;
            link.target = "_blank";
            link.rel = "noopener";
            title.append(link);
        } else {
            title.textContent = event.title;
        }
        const ends = event.ends_at ? new Date(event.ends_at) : null;
        const multiDay = ends && dayKey(ends) !== dayKey(start);
        const when = multiDay
            ? `Jusqu’au ${fmt({ day: "numeric", month: "long" }).format(ends)}`
            : `${label(start)} · ${hour(start)}${ends ? ` – ${hour(ends)}` : ""}`;
        const place = make("p", "agenda-place", `${when} · ${event.place}${event.city && event.city !== "Lille" ? `, ${event.city}` : ""}`);
        body.append(meta, title, place);
        if (!compact && event.description) body.append(make("p", "agenda-desc", event.description));
        if (!compact) {
            const actions = make("div", "agenda-actions");
            const add = make("button", "agenda-add", "Ajouter à mon agenda");
            add.type = "button";
            add.addEventListener("click", () => downloadIcs(event));
            actions.append(add);
            if (event.url) {
                const more = make("a", "agenda-more", "Infos et billets");
                more.href = event.url;
                more.target = "_blank";
                more.rel = "noopener";
                actions.append(more);
            }
            body.append(actions);
        }
        item.append(date, body);
        if (event.image_url) {
            const photo = make("img", "agenda-photo");
            photo.src = event.image_url;
            photo.alt = "";
            photo.loading = "lazy";
            photo.decoding = "async";
            photo.addEventListener("error", () => photo.remove(), { once: true });
            item.append(photo);
        }
        return item;
    }

    async function load() {
        const response = await fetch("/api/agenda");
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || "Agenda indisponible pour le moment.");
        return (result.events || []).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
    }

    // ── Bloc de l'accueil : les 7 prochains jours ──
    if (home) {
        const always = home.dataset.always === "1"; // page Région : le bloc reste visible (lien vers l'agenda)
        const nothing = (text) => {
            if (!always) return;
            home.querySelector(".agenda-home-track").replaceChildren(make("p", "agenda-home-empty", text));
            home.hidden = false;
        };
        load().then((events) => {
            const week = Date.now() + 7 * 86400000;
            const soon = events.filter((event) => Date.parse(event.starts_at) <= week).slice(0, 8);
            if (!soon.length) {
                nothing("Pas encore de sortie annoncée cette semaine : l’agenda complet se remplit au fil des jours.");
                return;
            }
            home.querySelector(".agenda-home-track").replaceChildren(...soon.map((event) => card(event, true)));
            home.hidden = false;
        }).catch((error) => {
            console.error("Agenda :", error.message);
            nothing("L’agenda est indisponible pour le moment.");
        });
    }

    // ── Page complète ──
    if (!page) return;
    const list = document.getElementById("agenda-list-public");
    const filters = document.getElementById("agenda-filters");
    let all = [];
    let active = "all";

    const inRange = (event, range) => {
        const start = new Date(event.starts_at);
        const now = new Date();
        if (range === "today") return dayKey(start) === dayKey(now) || (event.ends_at && start <= now && new Date(event.ends_at) >= now);
        if (range === "weekend") {
            // Vendredi soir, samedi ou dimanche, dans les 7 prochains jours (heure de Paris).
            const day = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(start);
            const ahead = (Date.parse(event.starts_at) - Date.now()) / 86400000;
            return ["Fri", "Sat", "Sun"].includes(day) && ahead <= 7;
        }
        if (range === "week") return Date.parse(event.starts_at) - Date.now() <= 7 * 86400000;
        if (range.startsWith("cat:")) return event.category === range.slice(4);
        return true;
    };

    function render() {
        const shown = all.filter((event) => inRange(event, active));
        if (!shown.length) {
            list.replaceChildren(typeof createEmptyState === "function"
                ? createEmptyState({
                    icon: "news",
                    title: all.length ? "Rien pour ce filtre" : "L’agenda arrive bientôt",
                    text: all.length ? "Essaie un autre filtre : d’autres sorties sont prévues." : "La rédaction prépare les sorties de la semaine à Lille et dans la région. Reviens vite !",
                    actions: all.length ? [{ label: "Tout afficher", primary: true, onClick: () => { active = "all"; paintFilters(); render(); } }] : [{ label: "Retour à la une", href: "index.html", primary: true }]
                })
                : make("p", "", "Aucune sortie pour le moment."));
            return;
        }
        // Regroupées par jour
        const groups = new Map();
        shown.forEach((event) => {
            const key = dayKey(new Date(event.starts_at));
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(event);
        });
        list.replaceChildren(...[...groups.values()].map((events) => {
            const section = make("section", "agenda-day");
            section.append(make("h2", "agenda-day-title", label(new Date(events[0].starts_at))), ...events.map((event) => card(event)));
            return section;
        }));
    }

    function paintFilters() {
        filters.hidden = !all.length; // agenda vide : pas de filtres inutiles
        const categories = [...new Set(all.map((event) => event.category))];
        const choices = [["all", "Tout"], ["today", "Aujourd’hui"], ["weekend", "Ce week-end"], ["week", "Cette semaine"], ...categories.map((name) => [`cat:${name}`, name])];
        filters.replaceChildren(...choices.map(([key, text]) => {
            const chip = make("button", "search-chip", text);
            chip.type = "button";
            chip.setAttribute("aria-pressed", String(key === active));
            chip.addEventListener("click", () => {
                active = key;
                window.lenversHaptic?.(8);
                paintFilters();
                render();
            });
            return chip;
        }));
    }

    load().then((events) => {
        all = events;
        paintFilters();
        render();
    }).catch((error) => {
        list.replaceChildren(typeof createEmptyState === "function"
            ? createEmptyState({ icon: "news", title: "Agenda indisponible", text: error.message, actions: [{ label: "Réessayer", primary: true, onClick: () => location.reload() }] })
            : make("p", "", error.message));
    });
})();
