// Gestion du consentement (RGPD, recommandations de la CNIL).
// L'envers ne dépose aucun traceur publicitaire ni de mesure d'audience. Seuls les contenus
// extérieurs intégrés aux articles (publications X, vidéos YouTube et Vimeo) peuvent déposer
// des cookies : ils ne se chargent qu'avec l'accord du lecteur, global (bandeau) ou au cas par cas.
// Refuser est aussi simple qu'accepter ; le choix est gardé 6 mois puis redemandé ;
// il se modifie à tout moment via « Gérer les cookies » en bas de chaque page.
(() => {
    if (window.lenversConsent) return;

    const KEY = "lenvers.consent";
    const VERSION = 1;
    const MAX_AGE = 182 * 24 * 60 * 60 * 1000; // environ 6 mois
    const PROVIDERS = { x: "X (ex-Twitter)", youtube: "YouTube", vimeo: "Vimeo" };

    function read() {
        try {
            const saved = JSON.parse(localStorage.getItem(KEY) || "null");
            if (!saved || saved.v !== VERSION || typeof saved.at !== "number") return null;
            if (Date.now() - saved.at > MAX_AGE) return null;
            return { external: saved.external === true, at: saved.at };
        } catch {
            return null;
        }
    }

    let choice = read();
    const listeners = new Set();

    function allowed(category) {
        if (category === "essential") return true;
        return category === "external" && choice?.external === true;
    }

    function emit() {
        listeners.forEach((listener) => {
            try { listener({ external: allowed("external") }); } catch (error) { console.error(error); }
        });
    }

    function set(next) {
        choice = { external: next.external === true, at: Date.now() };
        try { localStorage.setItem(KEY, JSON.stringify({ v: VERSION, ...choice })); } catch { /* navigation privée */ }
        hideBanner();
        emit();
    }

    // Choix fait dans un autre onglet : appliqué ici aussi.
    window.addEventListener("storage", (event) => {
        if (event.key !== KEY) return;
        choice = read();
        if (choice) hideBanner();
        emit();
    });

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text) node.textContent = text;
        return node;
    }

    function button(label, className, onClick) {
        const node = el("button", className, label);
        node.type = "button";
        node.addEventListener("click", onClick);
        return node;
    }

    function policyLink() {
        const link = el("a", "consent-policy", "Politique de confidentialité");
        link.href = "/legacy/confidentialite.html#stockage";
        return link;
    }

    // Bandeau : trois boutons de même taille et de même importance.
    let banner = null;
    function showBanner() {
        if (banner || !document.body) return;
        banner = el("section", "consent-banner");
        banner.setAttribute("role", "region");
        banner.setAttribute("aria-label", "Cookies et contenus extérieurs");
        const text = el("div", "consent-banner-text");
        text.append(
            el("p", "consent-title", "Vos données, votre choix"),
            el("p", "", "L’envers n’utilise ni publicité ni mesure d’audience. Certains articles intègrent des publications X ou des vidéos YouTube et Vimeo : ces services peuvent déposer des cookies et collecter des données. Acceptez-vous de les afficher ? Vous pourrez changer d’avis à tout moment via « Gérer les cookies », en bas de page."),
            policyLink()
        );
        const actions = el("div", "consent-actions");
        actions.append(
            button("Tout refuser", "consent-btn", () => set({ external: false })),
            button("Personnaliser", "consent-btn", () => openPanel()),
            button("Tout accepter", "consent-btn", () => set({ external: true }))
        );
        banner.append(text, actions);
        document.body.append(banner);
    }

    function hideBanner() {
        banner?.remove();
        banner = null;
    }

    // Panneau de réglages détaillés.
    let dialog = null;
    function openPanel() {
        if (!document.body) return;
        dialog?.remove();
        dialog = el("dialog", "consent-dialog");
        dialog.setAttribute("aria-labelledby", "consent-dialog-title");
        const title = el("h2", "consent-title", "Gérer les cookies");
        title.id = "consent-dialog-title";
        const intro = el("p", "", "Choisissez ce que vous autorisez. Votre choix est conservé 6 mois sur cet appareil.");

        const essential = el("div", "consent-category");
        const essentialHead = el("div", "consent-category-head");
        essentialHead.append(el("strong", "", "Indispensables"), el("span", "consent-always", "Toujours actifs"));
        essential.append(essentialHead, el("p", "", "Thème clair ou sombre, réglages de la radio, lectures sauvegardées, connexion au compte lecteur, copie hors connexion et ce choix lui-même. Ils ne servent qu’au fonctionnement du site et ne vous suivent pas."));

        const external = el("div", "consent-category");
        const externalHead = el("label", "consent-category-head");
        const toggle = el("input", "consent-switch");
        toggle.type = "checkbox";
        toggle.checked = allowed("external");
        externalHead.append(el("strong", "", "Contenus extérieurs"), toggle);
        external.append(externalHead, el("p", "", "Publications X (ex-Twitter), vidéos YouTube (mode « confidentialité renforcée ») et Vimeo intégrées aux articles. Ces services peuvent déposer des cookies et recevoir votre adresse IP, selon leurs propres règles. Refusés, ils sont remplacés par un bouton pour les afficher au cas par cas."));

        const actions = el("div", "consent-actions");
        const close = () => { dialog.close(); dialog.remove(); dialog = null; };
        actions.append(
            button("Tout refuser", "consent-btn", () => { set({ external: false }); close(); }),
            button("Enregistrer mon choix", "consent-btn", () => { set({ external: toggle.checked }); close(); }),
            button("Tout accepter", "consent-btn", () => { set({ external: true }); close(); })
        );
        const closeButton = button("×", "consent-close", close);
        closeButton.setAttribute("aria-label", "Fermer sans changer");
        dialog.append(closeButton, title, intro, essential, external, actions, policyLink());
        dialog.addEventListener("cancel", (event) => { event.preventDefault(); close(); });
        document.body.append(dialog);
        dialog.showModal();
    }

    // Contenu extérieur : chargé tout de suite si autorisé, sinon remplacé par un encart
    // « Afficher ce contenu » (une fois) / « Toujours autoriser » (règle le choix global).
    // mount : élément qui reçoit l'encart ; load : fonction qui affiche le vrai contenu dedans.
    function gate(mount, provider, load, link) {
        let done = false;
        let placeholder = null;
        const run = () => {
            if (done) return;
            done = true;
            listeners.delete(onChange);
            placeholder?.remove();
            load();
        };
        const onChange = (state) => { if (state.external) run(); };
        if (allowed("external")) { run(); return; }

        const name = PROVIDERS[provider] || "un service extérieur";
        placeholder = el("div", "consent-placeholder");
        placeholder.append(
            el("p", "consent-placeholder-title", `Contenu hébergé par ${name}`),
            el("p", "", `L’afficher permet à ${name} de déposer des cookies et de collecter des données vous concernant.`)
        );
        const actions = el("div", "consent-actions");
        actions.append(
            button("Afficher ce contenu", "consent-btn", run),
            button("Toujours autoriser", "consent-btn consent-btn-quiet", () => set({ external: true }))
        );
        placeholder.append(actions);
        if (link) {
            const open = el("a", "consent-placeholder-link", `Voir sur ${name} ↗`);
            open.href = link;
            open.target = "_blank";
            open.rel = "noopener";
            placeholder.append(open);
        }
        mount.append(placeholder);
        listeners.add(onChange);
    }

    // Lien « Gérer les cookies » ajouté au pied de chaque page, et boutons [data-consent-open].
    function wire() {
        document.querySelectorAll(".footer-legal").forEach((nav) => {
            if (nav.querySelector(".consent-manage")) return;
            const manage = button("Gérer les cookies", "consent-manage", openPanel);
            const admin = nav.querySelector('a[href*="adminlogin"]');
            nav.insertBefore(manage, admin || null);
        });
        document.addEventListener("click", (event) => {
            if (event.target.closest?.("[data-consent-open]")) { event.preventDefault(); openPanel(); }
        });
        if (!choice) showBanner();
    }

    window.lenversConsent = {
        allowed,
        set,
        gate,
        open: openPanel,
        onChange: (listener) => { listeners.add(listener); return () => listeners.delete(listener); }
    };

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire, { once: true });
    else wire();
})();
