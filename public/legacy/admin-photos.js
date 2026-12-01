// Administration : photos libres de droits.
// 1. Éditeur d'article : recherche dans Wikimedia Commons, Openverse et Pexels, choix en un clic
//    (adresse, légende et crédit remplis).
// 2. Génération IA : remplacement des photos reprises d'autres médias dans les articles existants.
(() => {
    "use strict";
    const $ = (id) => document.getElementById(id);
    const make = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    };
    async function requestJson(url, options = {}) {
        const response = await fetch(url, options);
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || `La requête a échoué (${response.status}).`);
        return result;
    }
    const setField = (id, value) => {
        const field = $(id);
        if (!field) return;
        field.value = value;
        field.dispatchEvent(new Event("input", { bubbles: true }));
    };

    // ── 1. Sélecteur dans l'éditeur ──
    const openButton = $("free-photo-open");
    const panel = $("free-photo-panel");
    const submitButton = $("free-photo-submit");
    const queryInput = $("free-photo-query");
    const status = $("free-photo-status");
    const grid = $("free-photo-grid");
    if (openButton && panel && submitButton && queryInput && status && grid) {
        openButton.addEventListener("click", () => {
            panel.hidden = !panel.hidden;
            openButton.setAttribute("aria-expanded", String(!panel.hidden));
            if (!panel.hidden) queryInput.focus();
        });

        // Entrée dans le champ : lance la recherche, sans envoyer le formulaire de l'article qui l'entoure.
        queryInput.addEventListener("keydown", (event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            search();
        });
        submitButton.addEventListener("click", search);

        async function search() {
            const query = queryInput.value.trim();
            if (!query) {
                status.textContent = "Écris ce que la photo doit montrer (un lieu, un objet, une personnalité…).";
                return;
            }
            status.textContent = "Recherche…";
            grid.replaceChildren();
            try {
                const { results, errors, pexels } = await requestJson(`/api/admin/free-photos?q=${encodeURIComponent(query)}`);
                if (!results.length) {
                    status.textContent = "Aucune photo libre pour cette recherche. Essaie des mots plus simples, ou en anglais.";
                    return;
                }
                status.textContent = `${results.length} photo${results.length > 1 ? "s" : ""} libre${results.length > 1 ? "s" : ""}. Clique pour l’utiliser.`
                    + (errors.length ? ` (Une banque n’a pas répondu.)` : "")
                   ;
                grid.replaceChildren(...results.map((photo) => {
                    const button = make("button", "free-photo-item");
                    button.type = "button";
                    const image = make("img");
                    image.src = photo.thumb;
                    image.alt = photo.description || "";
                    image.loading = "lazy";
                    image.addEventListener("error", () => button.remove(), { once: true });
                    button.append(image, make("span", "free-photo-credit", photo.credit));
                    button.title = photo.description || photo.credit;
                    button.addEventListener("click", () => {
                        setField("article-image-input", photo.url);
                        setField("article-credit-input", photo.credit);
                        const alt = $("article-alt-input");
                        // La légende décrit la photo : proposée si vide, à vérifier par la rédaction.
                        if (alt && !alt.value.trim()) setField("article-alt-input", (photo.description || `Photo d’illustration — ${query}`).slice(0, 180));
                        grid.querySelectorAll(".free-photo-item").forEach((item) => item.classList.toggle("is-chosen", item === button));
                        status.textContent = "Photo choisie : vérifie la légende, puis enregistre l’article.";
                    });
                    return button;
                }));
            } catch (error) {
                status.textContent = error.message;
            }
        }
    }

    // ── 2. Remplacement des photos de médias ──
    const previewButton = $("free-photo-preview");
    const runButton = $("free-photo-run");
    const batchStatus = $("free-photo-batch-status");
    const results = $("free-photo-results");
    const countLabel = $("free-photo-batch-count");
    if (!previewButton || !runButton) return;

    const showDone = (items, dryRun) => {
        items.forEach((item) => {
            const row = make("div", `free-photo-result${item.error ? " is-error" : ""}`);
            if (item.thumb) {
                const image = make("img");
                image.src = item.thumb;
                image.alt = "";
                image.loading = "lazy";
                row.append(image);
            }
            const text = make("div", "free-photo-result-text");
            const title = make("a", "", item.title);
            title.href = `article.html?slug=${encodeURIComponent(item.slug)}`;
            title.target = "_blank";
            text.append(title, make("small", "", item.error || `${dryRun ? "Proposée" : "Remplacée"} · ${item.credit}${item.query ? ` · recherche « ${item.query} »` : ""}`));
            row.append(text);
            results.append(row);
        });
    };

    const refreshCount = async () => {
        try {
            const { total } = await requestJson("/api/admin/free-photos", {
                method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ countOnly: true })
            });
            countLabel.textContent = total
                ? `${total} article${total > 1 ? "s" : ""} utilise${total > 1 ? "nt" : ""} encore une photo d’un autre média.`
                : "Tous les articles ont une photo libre ou de la rédaction.";
            runButton.disabled = !total;
            previewButton.disabled = !total;
        } catch (error) {
            countLabel.textContent = "";
        }
    };
    refreshCount();

    previewButton.addEventListener("click", async () => {
        previewButton.disabled = true;
        batchStatus.textContent = "Recherche de photos libres pour 3 articles…";
        results.replaceChildren();
        try {
            const { done } = await requestJson("/api/admin/free-photos", {
                method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dryRun: true, limit: 3 })
            });
            batchStatus.textContent = "Aperçu : rien n’a été modifié.";
            showDone(done, true);
        } catch (error) {
            batchStatus.textContent = error.message;
        } finally {
            previewButton.disabled = false;
        }
    });

    runButton.addEventListener("click", async () => {
        if (!window.confirm("Remplacer la photo de tous les articles qui utilisent une photo d’un autre média ? Les nouvelles photos sont libres de droits et créditées automatiquement.")) return;
        runButton.disabled = true;
        previewButton.disabled = true;
        results.replaceChildren();
        const skip = [];
        let handled = 0;
        let total = null;
        try {
            for (;;) {
                const answer = await requestJson("/api/admin/free-photos", {
                    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ limit: 2, skip })
                });
                if (total === null) total = answer.total;
                showDone(answer.done, false);
                const failed = answer.done.filter((item) => item.error);
                failed.forEach((item) => skip.push(item.slug));
                handled += answer.done.length - failed.length;
                batchStatus.textContent = `${handled} / ${total} photo${total > 1 ? "s" : ""} remplacée${handled > 1 ? "s" : ""}…`;
                // « remaining » compte encore les échecs de ce lot : ils seront écartés au prochain appel.
                if (!answer.done.length || answer.remaining - failed.length <= 0) break;
            }
            batchStatus.textContent = `Terminé : ${handled} photo${handled > 1 ? "s" : ""} remplacée${handled > 1 ? "s" : ""}${skip.length ? `, ${skip.length} en échec (voir la liste)` : ""}. Le site est à jour d’ici une minute.`;
        } catch (error) {
            batchStatus.textContent = `Interrompu après ${handled} photo${handled > 1 ? "s" : ""} : ${error.message} Relance pour continuer.`;
        } finally {
            refreshCount();
        }
    });
})();
