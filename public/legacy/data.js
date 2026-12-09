// ==========================================================================
// BASE DE DONNÉES DU MÉDIA (Contenu dynamique des rubriques)
// ==========================================================================
const mediaData = {
    politique: {
        titre: "Politique",
        citation: "Derrière les annonces et les petites phrases, nous suivons les décisions qui transforment vraiment le quotidien.",
        signature: "Notre ligne : comprendre avant de commenter",
        image: "https://images.unsplash.com/photo-1529101091764-c3526daf38fe?auto=format&fit=crop&q=80&w=1200",
        reperes: {
            titre: "Le temps des compromis",
            desc: "Du Parlement aux territoires, comment se construisent les équilibres politiques ? Notre décryptage d'une démocratie en mouvement.",
            liens: [
                "Budget : à l'Assemblée, les lignes commencent à bouger"
            ]
        },
        articles: [
            { categorie: "Institutions", type: "Décryptage", titre: "Budget : à l'Assemblée, les lignes commencent à bouger", desc: "Entre amendements et négociations, les députés cherchent un terrain d'entente. Retour sur les enjeux du débat." },
            { categorie: "Territoires", type: "Décryptage", titre: "Les maires veulent retrouver une marge de manœuvre", desc: "Services publics, logement, mobilités : les élus locaux racontent leurs priorités et leurs contraintes." }
        ]
    },
    societe: {
        titre: "Société",
        citation: "Enquêter au plus près du terrain pour raconter les mutations de notre quotidien et de nos modes de vie.",
        signature: "Notre ligne : le terrain avant tout",
        image: "https://images.unsplash.com/photo-1499856871958-5b9627545d1a?auto=format&fit=crop&q=80&w=1200",
        reperes: {
            titre: "La métamorphose des villes",
            desc: "Logement, mobilité et vivre-ensemble : comment les citoyens réinventent l'espace urbain au quotidien.",
            liens: [
                "Le renouveau des tiers-lieux culturels",
                "Les transports de demain en débat dans les métropoles"
            ]
        },
        articles: [
            { categorie: "Villes", type: "Reportage", titre: "Les nouveaux visages de la périphérie", desc: "Implantation d'entreprises et projets culturels : la redynamisation des zones urbaines secondaires." },
            { categorie: "Éducation", type: "Décryptage", titre: "L'alternance, nouveau tremplin des étudiants", desc: "Comment l'immersion professionnelle transforme durablement l'enseignement supérieur." },
            { categorie: "Santé", type: "Enquête", titre: "Prévention et bien-être au quotidien", desc: "L'évolution des routines de santé et des modes de vie chez les jeunes adultes." }
        ]
    },
    economie: {
        titre: "Économie",
        citation: "Comprendre les flux financiers et les mutations du travail pour mieux saisir les évolutions de notre société.",
        signature: "Notre ligne : les chiffres incarnés",
        image: "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&q=80&w=1200",
        reperes: {
            titre: "L'inflation s'installe",
            desc: "De l'alimentaire aux loisirs, comment l'évolution du pouvoir d'achat redessine nos habitudes de consommation.",
            liens: [
                "Les prix de l'alimentaire à la loupe",
                "Le budget loisirs des ménages en mutation"
            ]
        },
        articles: [
            { categorie: "Industrie", type: "Investigation", titre: "Du billet au VIP : un concert à plusieurs vitesses", desc: "Comment l'évolution des prix des places de concert transforme l'accès socio-économique à la musique live." },
            { categorie: "Consommation", type: "Enquête", titre: "Le marché de la seconde main explose", desc: "Face aux contraintes économiques, les plateformes de revente deviennent le premier réflexe d'achat." },
            { categorie: "Emploi", type: "Décryptage", titre: "La fin du salariat traditionnel ?", desc: "Le nombre d'indépendants ne cesse de croître, redéfinissant le rapport au travail." }
        ]
    },
    culture: {
        titre: "Culture",
        citation: "Au-delà du divertissement, nous explorons les œuvres qui racontent notre époque et bousculent nos certitudes.",
        signature: "Notre ligne : l'art comme grille de lecture",
        image: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&q=80&w=1200",
        reperes: {
            titre: "L'indépendance comme nouveau standard",
            desc: "Comment la création française résiste-t-elle à la standardisation ? Enquête sur un écosystème en pleine mutation.",
            liens: [
                "Le retour en force du cinéma d'auteur indépendant",
                "Quand les artistes s'affranchissent des maisons de disques"
            ]
        },
        articles: [
            { categorie: "Cinéma", type: "Critique", titre: "Le cinéma indépendant trouve un nouveau souffle", desc: "Loin des blockbusters, une nouvelle génération de réalisateurs impose sa vision et bouscule le box-office." },
            { categorie: "Musique", type: "Portrait", titre: "BEN PLG : Le gamin nordiste est devenu grand", desc: "Rencontre et plongée dans l'entourage d'un artiste ancré dans ses racines locales." },
            { categorie: "Littérature", type: "Entretien", titre: "Écrire la ville et les marges", desc: "Rencontre avec les auteurs qui font de la sociologie urbaine la matière première de leurs romans." }
        ]
    },
    planete: {
        titre: "Planète",
        citation: "Décrypter la transition écologique sans fatalisme mais avec une rigueur absolue sur les faits.",
        signature: "Notre ligne : l'urgence expliquée",
        image: "https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?auto=format&fit=crop&q=80&w=1200",
        reperes: {
            titre: "Cap sur la neutralité carbone",
            desc: "Les défis industriels et citoyens pour faire face au dérèglement climatique dans les territoires.",
            liens: [
                "Énergies renouvelables : l'état des lieux en région",
                "Préserver la biodiversité en milieu périurbain"
            ]
        },
        articles: [
            { categorie: "Climat", type: "Enquête", titre: "Vagues de chaleur : l'Europe face au défi de l'adaptation", desc: "Comment les villes modifient en urgence leur architecture pour anticiper les étés caniculaires." },
            { categorie: "Biodiversité", type: "Reportage", titre: "Le vivant vu de plus près", desc: "Des initiatives citoyennes se multiplient pour restaurer la faune et la flore locales." },
            { categorie: "Énergie", type: "Décryptage", titre: "La sobriété énergétique en pratique", desc: "Entreprises et collectivités locales partagent leurs retours d'expérience." }
        ]
    }
};

const extraCategories = {
    international: {
        titre: "International",
        citation: "Prendre le temps de replacer les grands enjeux internationaux dans leur contexte.",
        signature: "Notre ligne : contextualiser avant de conclure",
        image: "https://images.unsplash.com/photo-1529101091764-c3526daf38fe?auto=format&fit=crop&q=80&w=1200",
        reperes: { titre: "Comprendre les frontières", desc: "Explorer les liens entre territoires, parcours et échanges.", liens: ["Comprendre les frontières comme des espaces de vie"] },
        articles: []
    },
    region: {
        titre: "Région",
        citation: "La vie locale mérite le même temps d’enquête et la même curiosité que les grands sujets nationaux.",
        signature: "Notre ligne : regarder le monde depuis le terrain",
        image: "https://images.unsplash.com/photo-1518005020951-eccb494ad742?auto=format&fit=crop&q=80&w=1200",
        reperes: { titre: "Les territoires en mouvement", desc: "Des histoires de proximité pour éclairer les transformations des villes et des campagnes.", liens: ["Quand les lieux de mémoire changent de vie"] },
        articles: []
    },
    sports: {
        titre: "Sports",
        citation: "Au-delà des résultats, le sport raconte les liens, les lieux et les engagements qui nous rassemblent.",
        signature: "Notre ligne : le sport comme fait de société",
        image: "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&q=80&w=1200",
        reperes: { titre: "Le sport, en partage", desc: "Découvrir les pratiques sportives et la vie associative.", liens: ["Ce que les clubs amateurs font vivre au quotidien"] },
        articles: []
    }
};

Object.assign(mediaData, extraCategories);

const demoDate = () => {
    const parts = new Intl.DateTimeFormat("en-CA", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        timeZone: "Europe/Paris"
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
};

const defaultHomeArticles = [
    {
        slug: "france-villes-nouveau-souffle",
        categorie: "Villes",
        categoryKey: "societe",
        type: "Grand format",
        titre: "La France des villes cherche un nouveau souffle",
        desc: "Logement, transports, commerces : une exploration des choix qui transforment le quotidien urbain.",
        image: "https://images.unsplash.com/photo-1499856871958-5b9627545d1a?auto=format&fit=crop&q=85&w=900",
        alt: "Rue parisienne bordée d’immeubles",
        sections: [
            { titre: "La ville comme espace partagé", paragraphes: ["Chaque quartier porte des usages différents. Habiter, travailler, faire ses courses ou se déplacer dessinent des besoins qui se croisent, parfois se complètent, parfois entrent en tension. Les observer à hauteur de rue aide à comprendre ce qui rend un lieu accueillant."] },
            { titre: "Relier les usages", paragraphes: ["Les transports, les commerces et le logement sont souvent étudiés séparément. Pourtant, une décision sur l’un modifie la vie des autres : la distance aux services influe sur les déplacements, tandis que l’aménagement des espaces publics peut soutenir les commerces de proximité.", "Une approche utile commence par les parcours ordinaires et les expériences variées. Elle donne une place aux habitants, aux visiteurs et aux personnes qui travaillent dans le quartier, sans prétendre qu’une seule solution conviendrait partout."] },
            { titre: "Des réponses à l’échelle des lieux", paragraphes: ["Il n’existe pas de modèle urbain unique. Les ressources, les contraintes et l’histoire de chaque ville invitent à comparer des démarches plutôt qu’à chercher une recette universelle. Les projets peuvent être évalués au fil du temps, en rendant leurs objectifs et leurs limites compréhensibles."] }
        ]
    },
    {
        slug: "frontieres-espaces-de-vie",
        categorie: "Géopolitique",
        categoryKey: "international",
        type: "Décryptage",
        titre: "Comprendre les frontières comme des espaces de vie",
        desc: "Une introduction aux échanges, aux habitudes et aux questions qui se dessinent de part et d’autre d’une frontière.",
        image: "https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&q=85&w=900",
        alt: "Paysage au crépuscule",
        sections: [
            { titre: "Un trait et des réalités", paragraphes: ["Une frontière peut être une ligne sur une carte, mais elle est aussi un lieu traversé par des histoires, des échanges et des habitudes.", "Pour comprendre un territoire frontalier, il est utile de regarder les déplacements ordinaires, les langues parlées et les services auxquels les personnes ont accès. Ces éléments donnent du contexte sans réduire la vie locale à une seule question géopolitique."] },
            { titre: "Prendre le temps du contexte", paragraphes: ["Les enjeux internationaux se construisent dans la durée et mobilisent différents acteurs. Une explication accessible distingue les faits vérifiés, les interprétations et les questions qui restent ouvertes.", "Elle permet aussi d’éviter les raccourcis : une carte ne suffit pas à raconter les expériences individuelles et les liens entre communautés."] },
        ]
    },
    {
        slug: "budget-quotidien-reperes",
        categorie: "Économie",
        categoryKey: "economie",
        type: "Guide",
        titre: "Budget du quotidien : quelques repères pour mieux s’y retrouver",
        desc: "Une méthode simple pour classer ses dépenses et poser les bonnes questions, sans promesse de solution universelle.",
        image: "https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&q=85&w=900",
        alt: "Carnet et calculatrice sur un bureau",
        sections: [
            { titre: "Observer avant de décider", paragraphes: ["Noter ses dépenses sur une période choisie, puis les regrouper en catégories compréhensibles peut aider à clarifier ses habitudes, sans jugement et sans supposer que tous les foyers ont les mêmes besoins.", "Un suivi régulier peut mettre en évidence les dépenses fixes, les achats ponctuels et les moments où le budget est plus difficile à anticiper. Il n’est pas nécessaire de disposer d’un outil spécialisé pour commencer."] },
            { titre: "Des repères adaptés à chacun", paragraphes: ["Les priorités financières dépendent de la situation et des objectifs de chaque personne. Un conseil général ne remplace pas un accompagnement adapté, et aucune formule unique ne garantit un résultat.", "Prendre le temps de vérifier les échéances et de distinguer les dépenses essentielles des dépenses modulables peut aider à poser des questions plus précises."] },
        ]
    },
    {
        slug: "lieux-memoire-nouvelle-vie",
        categorie: "Patrimoine",
        categoryKey: "region",
        type: "Reportage",
        titre: "Quand les lieux de mémoire changent de vie",
        desc: "Comment raconter la transformation d’un bâtiment sans effacer les histoires et les usages qui l’ont façonné.",
        image: "https://images.unsplash.com/photo-1518005020951-eccb494ad742?auto=format&fit=crop&q=85&w=900",
        alt: "Architecture d’un bâtiment ancien",
        sections: [
            { titre: "Un lieu, plusieurs récits", paragraphes: ["Les bâtiments changent d’usage au fil du temps, mais leur histoire reste présente dans les souvenirs et les habitudes des habitants.", "Pour comprendre un lieu, on peut observer son architecture, ses accès et les traces visibles de ses fonctions passées. Les archives, lorsqu’elles existent, donnent un autre éclairage et doivent être citées avec précision."] },
            { titre: "Faire place aux usages", paragraphes: ["Un projet de transformation peut susciter des attentes différentes. Documenter les usages et les besoins suppose d’écouter plusieurs points de vue et de distinguer les intentions annoncées des changements effectivement réalisés.", "L’échelle régionale permet de relier l’histoire locale aux évolutions plus larges, sans faire d’un exemple isolé une règle générale."] },
            { titre: "Des images à contextualiser", paragraphes: ["Les photographies contribuent à raconter un lieu, à condition d’indiquer ce qu’elles montrent, où elles ont été prises et dans quel cadre. Une image illustrative ne constitue pas une preuve d’un événement."] }
        ]
    },
    {
        slug: "clubs-amateurs-vie-collective",
        categorie: "Clubs",
        categoryKey: "sports",
        type: "Société",
        titre: "Ce que les clubs amateurs font vivre au quotidien",
        desc: "Au-delà de la compétition, les associations sportives sont aussi des lieux de rencontre, d’apprentissage et d’engagement.",
        image: "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&q=85&w=900",
        alt: "Piste d’athlétisme et course à pied",
        sections: [
            { titre: "Le sport au-delà du résultat", paragraphes: ["Un club amateur peut être envisagé comme un espace de pratique et de vie collective.", "Les personnes qui encadrent, organisent et accueillent contribuent à rendre une pratique possible. Leurs rôles sont variés et mériteraient, dans un reportage, d’être documentés à partir de rencontres et de sources clairement identifiées."] },
            { titre: "Des pratiques diverses", paragraphes: ["Les expériences sportives dépendent de l’âge, des envies, de l’accessibilité des équipements et des possibilités locales. Une approche attentive évite de considérer la compétition comme l’unique manière de pratiquer.", "Les espaces, les horaires et les conditions d’accueil sont autant de pistes pour comprendre comment une activité s’inscrit dans le quotidien."] },
        ]
    }
];

const homeArticles = defaultHomeArticles.map((article) => ({ ...article }));

homeArticles.forEach((article) => {
    article.date = article.date || demoDate();
    article.dateISO = article.dateISO || article.date;
    const category = mediaData[article.categoryKey];
    if (category && !category.articles.some((item) => item.slug === article.slug)) {
        category.articles.unshift({
            slug: article.slug,
            categorie: article.categorie,
            type: article.type,
            titre: article.titre,
            desc: article.desc
        });
    }
});

function installSiteData(data) {
    if (!data || !Array.isArray(data.articles) || !data.categories ||
        typeof data.categories !== "object" || Array.isArray(data.categories)) {
        throw new Error("La réponse Supabase ne contient pas les données éditoriales attendues.");
    }

    // Côté lecteur seulement : l'administration doit modifier le texte tel qu'il est enregistré.
    if (!/admin/i.test(location.pathname)) {
        data.articles.forEach(applyFrenchSpacing);
        Object.values(data.categories).forEach((category) => (category.articles || []).forEach(applyFrenchSpacing));
    }

    Object.keys(mediaData).forEach((key) => delete mediaData[key]);
    Object.assign(mediaData, data.categories);
    homeArticles.splice(0, homeArticles.length, ...data.articles);
    // Alerte info et direct en cours (affichés par site.js en haut des pages).
    window.siteAntenne = { breaking: data.breaking || null, live: data.live || null };
}

// Texte complet des articles, chargé seulement quand il sert (recherche dans le texte) : les pages
// arrivent « légères ». Les textes sont ajoutés aux articles déjà en mémoire.
let fullDataPromise = null;
window.lenversFullData = () => {
    if (!window.lenversDataIsLight) return Promise.resolve(homeArticles);
    if (!fullDataPromise) {
        fullDataPromise = fetchSiteData().then((data) => {
            const bySlug = new Map((data.articles || []).map((article) => [article.slug, article]));
            homeArticles.forEach((article) => {
                const full = bySlug.get(article.slug);
                if (full?.sections?.length && !article.sections?.length) article.sections = full.sections;
            });
            window.lenversDataIsLight = false;
            return homeArticles;
        }).catch((error) => {
            fullDataPromise = null;
            throw error;
        });
    }
    return fullDataPromise;
};

// Temps de lecture : calculé par le serveur pour les pages « légères », sinon depuis le texte.
function readingMinutesOf(article) {
    if (Number.isFinite(article?.readingMinutes)) return article.readingMinutes;
    const words = (article?.sections || []).flatMap((section) => section.paragraphes || [])
        .join(" ").split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.ceil(words / 220));
}

// Typographie française : espace insécable avant « : ; ! ? » et dans les guillemets,
// pour qu'un titre ne commence jamais une ligne par un deux-points.
function frenchSpacing(text) {
    if (typeof text !== "string") return text;
    return text
        .replace(/ +([:;!?»])/g, " $1")
        .replace(/« +/g, "« ");
}

function applyFrenchSpacing(article) {
    if (!article || typeof article !== "object") return;
    article.titre = frenchSpacing(article.titre);
    article.desc = frenchSpacing(article.desc);
}

// Cache de navigation : les données du site restent 45 secondes dans la session.
// En passant d'une page à l'autre, la suivante s'affiche aussitôt, puis les données sont
// rafraîchies en arrière-plan pour la page d'après. L'administration lit toujours le serveur.
const SITE_DATA_CACHE_KEY = "lenvers-site-data";
const SITE_DATA_CACHE_MS = 45000;
const useSiteDataCache = !/admin/i.test(location.pathname);

function readSiteDataCache() {
    if (!useSiteDataCache) return null;
    try {
        const stored = JSON.parse(window.sessionStorage.getItem(SITE_DATA_CACHE_KEY) || "null");
        return stored && Date.now() - stored.at < SITE_DATA_CACHE_MS ? stored.data : null;
    } catch {
        return null;
    }
}

function writeSiteDataCache(data) {
    if (!useSiteDataCache) return;
    try {
        window.sessionStorage.setItem(SITE_DATA_CACHE_KEY, JSON.stringify({ at: Date.now(), data }));
    } catch { /* stockage plein ou désactivé : on lira le serveur à chaque page */ }
}

async function fetchSiteData() {
    const response = await fetch("/api/site-data");
    if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || `Chargement Supabase impossible (${response.status}).`);
    }
    const data = await response.json();
    writeSiteDataCache(data);
    return data;
}

// Données livrées avec la page par le serveur (pages servies déjà remplies) : aucune attente.
function readInlineSiteData() {
    const node = document.getElementById("lenvers-site-data");
    if (!node || /admin/i.test(location.pathname)) return null;
    try {
        return JSON.parse(node.textContent);
    } catch {
        return null;
    }
}

window.siteDataReady = (async () => {
    const inline = readInlineSiteData();
    if (inline) {
        try {
            // Données « légères » (sans le texte des articles) : jamais réutilisées par une autre page,
            // qui pourrait avoir besoin du texte (recherche…).
            if (!inline.light) writeSiteDataCache(inline);
            window.lenversDataIsLight = inline.light === true;
            installSiteData(inline);
            window.dispatchEvent(new CustomEvent("lenvers:data-loaded"));
            return { source: "page" };
        } catch {
            /* données incomplètes : on lit le serveur */
        }
    }
    const cached = readSiteDataCache();
    if (cached) {
        try {
            installSiteData(cached);
            window.dispatchEvent(new CustomEvent("lenvers:data-loaded"));
            // Rafraîchi en arrière-plan pour la page suivante (sans redessiner celle-ci).
            window.setTimeout(() => fetchSiteData().catch(() => {}), 1500);
            return { source: "cache" };
        } catch {
            /* cache invalide : on lit le serveur */
        }
    }
    try {
        installSiteData(await fetchSiteData());
        window.dispatchEvent(new CustomEvent("lenvers:data-loaded"));
        return { source: "supabase" };
    } catch (error) {
        console.error("Les données Supabase sont indisponibles ; le contenu local de secours reste affiché.", error);
        return { source: "demo", error };
    }
})();

// Fin du chargement : les blocs d'attente laissent place au vrai contenu (après le rendu des pages).
window.siteDataReady.finally(() => {
    window.setTimeout(() => document.documentElement.classList.remove("data-pending"), 0);
});

// ── Heures relatives et articles nouveaux depuis la dernière visite ──
// La « dernière visite » est figée pour toute la session de navigation : un article reste
// marqué « Nouveau » tant que la personne n'a pas fermé l'onglet.
const previousVisit = (() => {
    const key = "lenvers-last-visit";
    try {
        let previous = window.sessionStorage.getItem(key);
        if (previous === null) {
            previous = window.localStorage.getItem(key) || "0";
            window.sessionStorage.setItem(key, previous);
        }
        window.localStorage.setItem(key, String(Date.now()));
        return Number(previous) || 0;
    } catch {
        return 0;
    }
})();

const PARIS_DAY_FORMAT = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" });
function parisDayNumber(date) {
    const [y, m, d] = PARIS_DAY_FORMAT.format(date).split("-").map(Number);
    return Date.UTC(y, m - 1, d) / 86400000;
}

// Une règle unique sur tout le site : « à l’instant », « il y a 12 min », « il y a 3 h » (le jour même),
// « hier », puis la date (« 23 nov. », avec l'année au-delà de dix mois).
function relativeTime(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const dateOnly = !/T\d/.test(String(value));
    const days = parisDayNumber(new Date()) - parisDayNumber(date);
    if (!dateOnly) {
        const minutes = Math.floor((Date.now() - date.getTime()) / 60000);
        if (minutes < 1) return "à l’instant";
        if (minutes < 60) return `il y a ${minutes} min`;
        if (minutes < 60 * 12 || (days === 0 && minutes < 60 * 24)) return `il y a ${Math.floor(minutes / 60)} h`;
    } else if (days === 0) {
        return "aujourd’hui";
    }
    if (days === 1) return "hier";
    return new Intl.DateTimeFormat("fr-FR", {
        day: "numeric",
        month: "short",
        ...(days > 300 ? { year: "numeric" } : {}),
        timeZone: "Europe/Paris"
    }).format(date);
}

function isNewSinceLastVisit(value) {
    if (!previousVisit || !value || !/T\d/.test(String(value))) return false;
    const time = Date.parse(value);
    return Number.isFinite(time) && time > previousVisit && Date.now() - time < 3 * 86400000;
}

function createNewBadge() {
    const badge = document.createElement("span");
    badge.className = "new-badge";
    badge.textContent = "Nouveau";
    return badge;
}

// Photo d'article allégée, à la largeur affichée : /api/img la redimensionne et la convertit en WebP.
// Les photos Unsplash (rubriques) ont leur propre réglage de largeur. Aperçu et admin : photo d'origine.
function articleImageUrl(article, width = 800) {
    const src = article?.image || "";
    if (!src) return src;
    if (src.startsWith("https://images.unsplash.com/")) {
        try {
            const url = new URL(src);
            url.searchParams.set("w", String(width));
            url.searchParams.set("auto", "format");
            return url.href;
        } catch {
            return src;
        }
    }
    if (!article.slug || article.isPublished === false || /admin/i.test(location.pathname)
        || new URLSearchParams(location.search).has("preview")) return src;
    const version = Date.parse(article.updatedAt || article.dateISO || "") || 0;
    // Tout dans le chemin : le cache Netlify ignore les paramètres « ?… » et confondrait les photos.
    return `/api/img/${encodeURIComponent(article.slug)}/${width}/${version.toString(36)}`;
}

// Cadrage choisi dans l'admin (« #cadrage=50-30 » à la fin de l'adresse), appliqué à toutes les photos.
function imageFocus(url) {
    const match = /#cadrage=(\d{1,3})-(\d{1,3})$/.exec(url || "");
    return match ? `${match[1]}% ${match[2]}%` : "";
}

function applyImageFocus(image) {
    if (image.hasAttribute("data-no-focus")) return;
    const src = image.getAttribute("src") || "";
    const slug = src.match(/\/api\/img\/([^/]+)\//)?.[1];
    const focus = imageFocus(src)
        || (slug ? imageFocus(homeArticles.find((article) => article.slug === decodeURIComponent(slug))?.image) : "");
    if (focus) {
        image.style.objectPosition = focus;
        image.dataset.focused = "1";
    } else if (image.dataset.focused) {
        image.style.objectPosition = "";
        delete image.dataset.focused;
    }
}

new MutationObserver((changes) => changes.forEach((change) => {
    if (change.type === "attributes") {
        if (change.target.tagName === "IMG") applyImageFocus(change.target);
        return;
    }
    change.addedNodes.forEach((node) => {
        if (node.tagName === "IMG") applyImageFocus(node);
        else node.querySelectorAll?.("img").forEach(applyImageFocus);
    });
})).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
window.addEventListener("lenvers:data-loaded", () => document.querySelectorAll("img").forEach(applyImageFocus));

// Petite carte d'article (photo, rubrique · date, titre) : « Pour vous », suggestions des pages vides.
function createMiniCard(article) {
    const link = document.createElement("a");
    link.className = "for-you-card";
    link.href = `article.html?slug=${encodeURIComponent(article.slug)}`;
    const media = document.createElement("span");
    media.className = "for-you-media";
    const image = document.createElement("img");
    image.src = articleImageUrl(article, 400);
    image.alt = article.alt || `Illustration : ${article.titre}`;
    image.loading = "lazy";
    image.decoding = "async";
    media.append(image);
    const copy = document.createElement("span");
    copy.className = "for-you-copy";
    const meta = document.createElement("span");
    meta.className = "for-you-meta";
    const stamp = article.dateISO || article.date;
    meta.textContent = [article.categorie || mediaData[article.categoryKey]?.titre, relativeTime(stamp)].filter(Boolean).join(" · ");
    if (isNewSinceLastVisit(stamp)) meta.prepend(createNewBadge());
    const title = document.createElement("span");
    title.className = "for-you-title";
    title.textContent = article.titre;
    copy.append(meta, title);
    link.append(media, copy);
    return link;
}

// Les articles les plus récents (pour proposer quelque chose à lire sur une page vide).
function latestArticles(count = 3, exclude = []) {
    const skip = new Set(exclude);
    return homeArticles
        .filter((article) => article.slug && !skip.has(article.slug))
        .sort((a, b) => (Date.parse(b.dateISO || b.date) || 0) - (Date.parse(a.dateISO || a.date) || 0))
        .slice(0, count);
}

const EMPTY_ICONS = {
    search: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="27" cy="27" r="15" fill="none" stroke="currentColor" stroke-width="4"/><path d="M38 38l13 13" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M20 24a8 8 0 0 1 7-5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".5"/></svg>',
    bookmark: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M19 10h26a3 3 0 0 1 3 3v41l-16-10-16 10V13a3 3 0 0 1 3-3z" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><path d="M32 20v14M25 27h14" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>',
    news: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="10" y="12" width="44" height="40" rx="5" fill="currentColor" fill-opacity=".12" stroke="currentColor" stroke-width="4"/><path d="M19 24h26M19 32h26M19 40h15" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>'
};

// Page ou liste vide : illustration, message, actions et, si possible, de quoi lire.
function createEmptyState({ icon = "news", title, text = "", actions = [], chips = [], suggestions = [], suggestionsTitle = "À lire en ce moment" }) {
    const box = document.createElement("div");
    box.className = "empty-state";
    const art = document.createElement("div");
    art.className = "empty-state-art";
    art.innerHTML = EMPTY_ICONS[icon] || EMPTY_ICONS.news;
    const heading = document.createElement("p");
    heading.className = "empty-state-title";
    heading.textContent = title;
    box.append(art, heading);
    if (text) box.append(Object.assign(document.createElement("p"), { className: "empty-state-text", textContent: text }));
    if (actions.length) {
        const row = document.createElement("div");
        row.className = "empty-state-actions";
        actions.forEach(({ label, href, onClick, primary }) => {
            const item = document.createElement(href ? "a" : "button");
            item.className = primary ? "empty-state-btn is-primary" : "empty-state-btn";
            item.textContent = label;
            if (href) item.href = href;
            else item.type = "button";
            if (onClick) item.addEventListener("click", onClick);
            row.append(item);
        });
        box.append(row);
    }
    if (chips.length) {
        const row = document.createElement("div");
        row.className = "empty-state-chips";
        chips.forEach(({ label, href, onClick }) => {
            const chip = document.createElement(href ? "a" : "button");
            chip.className = "search-chip";
            chip.textContent = label;
            if (href) chip.href = href;
            else chip.type = "button";
            if (onClick) chip.addEventListener("click", onClick);
            row.append(chip);
        });
        box.append(row);
    }
    if (suggestions.length) {
        const label = document.createElement("p");
        label.className = "empty-state-suggest-title";
        label.textContent = suggestionsTitle;
        const grid = document.createElement("div");
        grid.className = "for-you-grid empty-state-grid";
        grid.append(...suggestions.map(createMiniCard));
        box.append(label, grid);
    }
    return box;
}

function slugifyArticle(title) {
    return title.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function formatArticleType(type) {
    return String(type || "").replace(/\s*[·—-]\s*démonstration$/i, "").trim();
}

function getArticleBySlug(slug) {
    const storedArticle = homeArticles.find((article) => article.slug === slug);
    if (storedArticle) return storedArticle;

    for (const [categoryKey, category] of Object.entries(mediaData)) {
        const article = category.articles.find((item) =>
            (item.slug || slugifyArticle(item.titre)) === slug
        );
        if (article) {
            return {
                ...article,
                slug,
                categoryKey,
                categorie: article.categorie || category.titre,
                desc: article.desc || "",
                image: category.image,
                alt: `Illustration de la rubrique ${category.titre}`,
                date: demoDate(),
                dateISO: demoDate(),
                sections: [
                    { titre: "À retenir", paragraphes: [article.desc] },
                    { titre: "Prendre du recul", paragraphes: ["Comprendre un sujet suppose de replacer les informations dans leur contexte et de distinguer les éléments établis des pistes d’interprétation."] }
                ]
            };
        }
    }
    return null;
}

// ==========================================================================
// PAGE RUBRIQUE — UNE À LA UNE ET CARTES ILLUSTRÉES
// ==========================================================================
const fallbackPhotoIds = [
    "photo-1499856871958-5b9627545d1a",
    "photo-1519608487953-e999c86e7455",
    "photo-1554224155-6726b3ff858f",
    "photo-1518005020951-eccb494ad742",
    "photo-1461896836934-ffe607ba8211",
    "photo-1501386761578-eac5c94b800a",
    "photo-1611974789855-9c2a0a7236a3",
    "photo-1518531933037-91b2f5f229cc"
];

function photoForArticle(article, category, index) {
    if (article.image) return article.image;
    if (index === 0 && category.image) return category.image;
    const id = fallbackPhotoIds[index % fallbackPhotoIds.length];
    return `https://images.unsplash.com/${id}?auto=format&fit=crop&q=85&w=800`;
}

function setupRubriqueCarousel(track) {
    const carousel = track.closest(".rub-carousel");
    if (!carousel) return;
    const previous = carousel.querySelector(".rub-nav-prev");
    const next = carousel.querySelector(".rub-nav-next");
    if (!previous || !next) return;

    const isStacked = () => window.matchMedia("(max-width: 760px)").matches;
    const pageWidth = () => {
        const card = track.querySelector(".rub-card");
        if (!card) return track.clientWidth;
        const unit = card.getBoundingClientRect().width
            + (parseFloat(window.getComputedStyle(track).columnGap) || 0);
        return unit * Math.max(1, Math.round(track.clientWidth / unit));
    };
    const update = () => {
        const overflow = track.scrollWidth - track.clientWidth;
        const scrollable = !isStacked() && overflow > 4;
        previous.hidden = !scrollable;
        next.hidden = !scrollable;
        if (!scrollable) return;
        previous.disabled = track.scrollLeft <= 2;
        next.disabled = track.scrollLeft >= overflow - 2;
    };

    previous.addEventListener("click", () => track.scrollBy({ left: -pageWidth(), behavior: "smooth" }));
    next.addEventListener("click", () => track.scrollBy({ left: pageWidth(), behavior: "smooth" }));

    let scheduled = false;
    track.addEventListener("scroll", () => {
        if (scheduled) return;
        scheduled = true;
        window.requestAnimationFrame(() => {
            scheduled = false;
            update();
        });
    }, { passive: true });
    window.addEventListener("resize", update);
    window.addEventListener("load", update);
    update();
}

// Bouton « Voir tous les articles » : passe le carrousel horizontal en grille verticale.
// Visible seulement quand des articles sont réellement masqués (le carrousel déborde
// horizontalement). Sur mobile, le CSS masque le bouton (la grille montre déjà tout).
function setupSeeMore(track, total) {
    const carousel = track.closest(".rub-carousel");
    const row = carousel?.parentElement?.querySelector(".rub-more-row");
    const button = document.getElementById("rub-see-more");
    if (!carousel || !row || !button) return;

    const update = () => {
        if (carousel.classList.contains("is-expanded")) {
            row.hidden = false;
            return;
        }
        const overflows = track.scrollWidth - track.clientWidth > 4;
        row.hidden = !(overflows && total > 3);
    };

    button.addEventListener("click", () => {
        const expanded = carousel.classList.toggle("is-expanded");
        button.setAttribute("aria-expanded", expanded ? "true" : "false");
        button.querySelector(".rub-see-more-label").textContent =
            expanded ? "Réduire la liste" : "Voir tous les articles";
        button.querySelector(".rub-see-more-arrow").textContent = expanded ? "↑" : "↓";
        update();
    });

    // Mesure fiable : après deux rAF (fin de la mise en page), puis au chargement
    // des images (leur taille peut réduire le débordement), puis au redimensionnement.
    requestAnimationFrame(() => requestAnimationFrame(update));
    window.addEventListener("load", update);
    window.addEventListener("resize", update);
}

function revealCards(track) {
    const cards = [...track.querySelectorAll(".rub-card")];
    if (!("IntersectionObserver" in window)
        || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    track.classList.add("is-armed");
    let observerAlive = false;
    let batchSize = 0;
    let batchStart = 0;
    const observer = new IntersectionObserver((entries) => {
        observerAlive = true;
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const now = entry.time || performance.now();
            if (now - batchStart > 140) {
                batchStart = now;
                batchSize = 0;
            }
            entry.target.style.setProperty("--card-index", String(Math.min(batchSize, 5)));
            batchSize += 1;
            entry.target.classList.add("is-in");
            observer.unobserve(entry.target);
        });
    }, { threshold: 0, rootMargin: "0px 0px -40px 0px" });

    cards.forEach((card) => observer.observe(card));
    window.setTimeout(() => {
        if (observerAlive) return;
        cards.forEach((card) => card.classList.add("is-in"));
        observer.disconnect();
    }, 2000);
}

// Si une photo ne se charge pas, on affiche celle de la rubrique plutôt qu'un cadre cassé.
function useFallbackImage(image, fallback) {
    image.addEventListener("error", () => {
        if (fallback && image.src !== fallback) image.src = fallback;
    });
}

async function renderCategoryPage() {
    const titleElement = document.getElementById("rubrique-title");
    if (!titleElement) return;
    await window.siteDataReady;

    const params = new URLSearchParams(window.location.search);
    const requestedCategory = params.get("cat") || "politique";
    const cat = mediaData[requestedCategory] ? requestedCategory : "politique";
    const data = mediaData[cat];
    document.title = `L’envers — ${data.titre}`;
    document.getElementById("ariane-current").textContent = data.titre;
    titleElement.textContent = data.titre;
    document.documentElement.dataset.rubrique = cat;

    const publishedBySlug = new Map(homeArticles.map((article) => [article.slug, article]));
    const articles = data.articles.map((article, index) => {
        const slug = article.slug || slugifyArticle(article.titre);
        const source = publishedBySlug.get(slug) || article;
        return {
            slug,
            titre: article.titre,
            desc: article.desc || source.desc || "",
            categorie: article.categorie || data.titre,
            type: article.type || "",
            image: source.image ? articleImageUrl({ ...source, slug }, index === 0 ? 1200 : 800) : photoForArticle(source, data, index),
            dateISO: source.dateISO || source.date || article.dateISO || "",
            href: `article.html?slug=${encodeURIComponent(slug)}`
        };
    });

    const featuredSection = document.getElementById("rub-featured");
    const track = document.getElementById("articles-container");
    const count = document.querySelector(".article-count");
    if (articles.length === 0) {
        if (featuredSection) featuredSection.hidden = true;
        track.replaceChildren(createEmptyState({
            icon: "news",
            title: "Pas encore d’article ici",
            text: "La rédaction prépare les premiers sujets de cette rubrique. En attendant :",
            actions: [{ label: "Retour à la une", href: "index.html", primary: true }],
            suggestions: latestArticles(4)
        }));
        if (count) count.textContent = "0 article";
        return;
    }

    if (featuredSection) {
        const featured = articles[0];
        const card = document.getElementById("rub-featured-card");
        const image = document.getElementById("rub-featured-image");
        card.href = featured.href;
        image.src = featured.image;
        image.alt = "";
        document.getElementById("rub-featured-category").textContent = featured.categorie;
        document.getElementById("rub-featured-type").textContent = formatArticleType(featured.type);
        document.getElementById("rub-featured-title").textContent = featured.titre;
        document.getElementById("rub-featured-desc").textContent = featured.desc;
        featuredSection.hidden = false;
        useFallbackImage(image, data.image);
    }

    // L'article mis en avant n'est pas répété dans « À lire aussi ».
    const rest = featuredSection ? articles.slice(1) : articles;
    const collection = document.getElementById("rub-collection");
    if (collection) collection.hidden = rest.length === 0;

    track.replaceChildren(...rest.map((article) => {
        const card = document.createElement("a");
        card.className = "rub-card";
        card.href = article.href;
        card.setAttribute("role", "listitem");

        const media = document.createElement("div");
        media.className = "rub-card-media";
        const image = document.createElement("img");
        image.src = article.image;
        image.alt = "";
        image.loading = "lazy";
        image.decoding = "async";
        useFallbackImage(image, data.image);
        const shade = document.createElement("div");
        shade.className = "rub-card-shade";
        const badge = document.createElement("span");
        badge.className = "rub-card-badge";
        badge.textContent = article.categorie;
        media.append(image, shade, badge);

        const copy = document.createElement("div");
        copy.className = "rub-card-copy";
        const heading = document.createElement("h3");
        heading.className = "rub-card-title";
        heading.textContent = article.titre;
        const summary = document.createElement("p");
        summary.className = "rub-card-summary";
        summary.textContent = article.desc;
        const more = document.createElement("span");
        more.className = "rub-card-more";
        more.append("Lire", Object.assign(document.createElement("span"), { textContent: "→", ariaHidden: "true" }));
        const when = relativeTime(article.dateISO);
        if (when) {
            const time = document.createElement("time");
            time.className = "card-time";
            time.dateTime = article.dateISO;
            time.textContent = when;
            if (isNewSinceLastVisit(article.dateISO)) time.prepend(createNewBadge());
            copy.append(time);
        }
        copy.append(heading, summary, more);
        card.append(media, copy);
        return card;
    }));

    if (count) count.textContent = `${rest.length} article${rest.length > 1 ? "s" : ""}`;
    setupRubriqueCarousel(track);
    setupSeeMore(track, rest.length);
    revealCards(track);
    if (typeof window.decorateSavedArticleCards === "function") window.decorateSavedArticleCards();

    document.querySelectorAll(".main-nav a").forEach((link) => {
        const href = link.getAttribute("href");
        link.classList.toggle("active", Boolean(href) && href.includes(`cat=${cat}`));
    });
}

document.addEventListener("DOMContentLoaded", renderCategoryPage, { once: true });