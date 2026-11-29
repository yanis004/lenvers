// Sondage de la semaine (page d'accueil) : vote en un toucher, puis résultats en barres.
(() => {
    const section = document.getElementById("poll-section");
    const card = document.getElementById("poll-card");
    if (!section || !card) return;
    const percent = (value, total) => (total ? Math.round((value / total) * 100) : 0);

    function renderResults(poll, highlight) {
        const list = document.createElement("ul");
        list.className = "poll-results";
        const max = Math.max(...poll.counts);
        poll.options.forEach((option, index) => {
            const share = percent(poll.counts[index], poll.total);
            const item = document.createElement("li");
            item.className = "poll-result";
            if (index === poll.voted) item.classList.add("is-mine");
            if (poll.counts[index] === max && max > 0) item.classList.add("is-leading");
            const label = document.createElement("span");
            label.className = "poll-result-label";
            label.textContent = option;
            const value = document.createElement("span");
            value.className = "poll-result-value";
            value.textContent = `${share} %`;
            const bar = document.createElement("span");
            bar.className = "poll-result-bar";
            bar.style.setProperty("--share", "0%");
            item.append(bar, label, value);
            list.append(item);
            // Les barres se remplissent après l'affichage (animation douce).
            requestAnimationFrame(() => requestAnimationFrame(() => bar.style.setProperty("--share", `${share}%`)));
        });
        const total = document.createElement("p");
        total.className = "poll-total";
        total.textContent = `${poll.total} vote${poll.total > 1 ? "s" : ""}${highlight ? ` · ${highlight}` : ""}`;
        return [list, total];
    }

    function render(poll, message = "") {
        const question = document.createElement("p");
        question.className = "poll-question";
        question.textContent = poll.question;
        if (poll.voted !== null && poll.voted !== undefined) {
            card.replaceChildren(question, ...renderResults(poll, message || "merci pour ton vote"));
            return;
        }
        const options = document.createElement("div");
        options.className = "poll-options";
        options.setAttribute("role", "group");
        options.setAttribute("aria-label", poll.question);
        const status = document.createElement("p");
        status.className = "poll-status";
        status.setAttribute("role", "status");
        poll.options.forEach((option, index) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "poll-option";
            button.textContent = option;
            button.addEventListener("click", async () => {
                options.querySelectorAll("button").forEach((item) => { item.disabled = true; });
                button.classList.add("is-choosing");
                status.textContent = "";
                try {
                    const response = await fetch("/api/poll", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ pollId: poll.id, option: index })
                    });
                    const result = await response.json().catch(() => ({}));
                    if (!response.ok || !result.poll) throw new Error(result.error || "Vote impossible pour le moment.");
                    window.lenversHaptic?.(15);
                    render(result.poll, result.message?.startsWith("Tu as déjà") ? "tu avais déjà voté" : "");
                } catch (error) {
                    status.textContent = error.message === "Failed to fetch" ? "Connexion impossible. Réessaie dans un instant." : error.message;
                    options.querySelectorAll("button").forEach((item) => { item.disabled = false; });
                    button.classList.remove("is-choosing");
                }
            });
            options.append(button);
        });
        const hint = document.createElement("p");
        hint.className = "poll-total";
        hint.textContent = poll.total ? `${poll.total} vote${poll.total > 1 ? "s" : ""} · vote pour voir les résultats` : "Sois le premier à voter";
        card.replaceChildren(question, options, status, hint);
    }

    fetch("/api/poll", { cache: "no-store" })
        .then((response) => response.json())
        .then((result) => {
            if (!result.poll) return;
            render(result.poll);
            section.hidden = false;
        })
        .catch(() => { /* pas de sondage affiché si le service ne répond pas */ });
})();
