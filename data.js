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
        image: "https://images.unsplash.com/photo-1493225457124-a1a2a5956093?auto=format&fit=crop&q=80&w=1200",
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

const ARTICLE_STORAGE_KEY = "lenvers.articles.v1";
let articleStorageError = null;
const articleStorage = {
    get error() {
        return articleStorageError;
    },
    save(articles) {
        try {
            window.localStorage.setItem(ARTICLE_STORAGE_KEY, JSON.stringify(articles));
            articleStorageError = null;
            return true;
        } catch (error) {
            articleStorageError = error instanceof Error ? error.message : "Erreur de stockage inconnue";
            console.error("Impossible d’enregistrer les articles dans ce navigateur.", error);
            return false;
        }
    }
};

function loadHomeArticles() {
    try {
        const storedArticles = window.localStorage.getItem(ARTICLE_STORAGE_KEY);
        if (storedArticles === null) return defaultHomeArticles;

        const parsedArticles = JSON.parse(storedArticles);
        if (!Array.isArray(parsedArticles)) throw new Error("Les articles enregistrés ne sont pas une liste.");

        return parsedArticles.map((article, index) => {
            if (!article || typeof article !== "object" || Array.isArray(article)) {
                throw new Error(`L’article enregistré numéro ${index + 1} est invalide.`);
            }
            if (typeof article.slug !== "string" || !article.slug ||
                typeof article.titre !== "string" || !article.titre ||
                typeof article.categoryKey !== "string" || !mediaData[article.categoryKey] ||
                !Array.isArray(article.sections)) {
                throw new Error(`Les données de l’article numéro ${index + 1} sont incomplètes.`);
            }
            return article;
        });
    } catch (error) {
        articleStorageError = error instanceof Error ? error.message : "Erreur de lecture inconnue";
        console.error("Impossible de lire les articles enregistrés dans ce navigateur.", error);
        return defaultHomeArticles;
    }
}

const homeArticles = loadHomeArticles();

homeArticles.forEach((article) => {
    article.date = article.date || demoDate();
    article.dateISO = article.dateISO || article.date;
    const category = mediaData[article.categoryKey];
    article.categoryTitle = category ? category.titre : article.categorie;
    if (category) {
        category.articles.unshift({
            categorie: article.categorie,
            type: article.type,
            titre: article.titre,
            desc: article.desc,
            slug: article.slug
        });
    }
});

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
// PAGE RUBRIQUE — INJECTION DU CONTENU
// Le dernier article est mis en avant, puis toute la rubrique défile en
// cartes carrées : carrousel horizontal sur grand écran, pile sur téléphone.
// ==========================================================================

// Photos de secours pour les articles qui n'ont pas d'image
// propre. La rotation est calculée sur la position de l'article : une même
// carte garde donc toujours la même illustration.
const fallbackPhotoIds = [
    "photo-1499856871958-5b9627545d1a",
    "photo-1519608487953-e999c86e7455",
    "photo-1554224155-6726b3ff858f",
    "photo-1518005020951-eccb494ad742",
    "photo-1461896836934-ffe607ba8211",
    "photo-1493225457124-a1a2a5956093",
    "photo-1611974789855-9c2a0a7236a3",
    "photo-1518531933037-91b2f5f229cc"
];

function photoForArticle(article, category, index) {
    if (article.image) return article.image;
    // La première carte reprend l'image de la rubrique, les suivantes piochent
    // dans la réserve pour éviter huit fois la même photo.
    if (index === 0 && category.image) return category.image;
    const id = fallbackPhotoIds[index % fallbackPhotoIds.length];
    return `https://images.unsplash.com/${id}?auto=format&fit=crop&q=85&w=800`;
}

// Rend les flèches de défilement utilisables et les masque quand il n'y a
// rien à faire défiler (ou sur téléphone, où les cartes s'empilent).
function setupRubriqueCarousel(track) {
    const carousel = track.closest(".rub-carousel");
    if (!carousel) return;
    const previous = carousel.querySelector(".rub-nav-prev");
    const next = carousel.querySelector(".rub-nav-next");
    if (!previous || !next) return;

    const isStacked = () => window.matchMedia("(max-width: 760px)").matches;

    // Un clic fait défiler d'une « page » : autant de cartes qu'il en tient à l'écran.
    const pageWidth = () => {
        const card = track.querySelector(".rub-card");
        if (!card) return track.clientWidth;
        const unit = card.getBoundingClientRect().width
            + (parseFloat(window.getComputedStyle(track).columnGap) || 0);
        const visible = Math.max(1, Math.round(track.clientWidth / unit));
        return unit * visible;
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

    previous.addEventListener("click", () => {
        track.scrollBy({ left: -pageWidth(), behavior: "smooth" });
    });
    next.addEventListener("click", () => {
        track.scrollBy({ left: pageWidth(), behavior: "smooth" });
    });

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

// Chaque carte monte quand elle arrive à l'écran, décalée de quelques dizaines
// de millisecondes sur ses voisines pour donner une cascade. Si l'observateur
// ne répond pas, un minuteur affiche tout : une carte invisible est bien pire
// qu'une animation manquée.
function revealCards(track) {
    const cards = [...track.querySelectorAll(".rub-card")];

    // Sans observateur ou en mouvement réduit, on ne touche à rien : les cartes
    // restent visibles telles qu'elles viennent d'être créées.
    if (!("IntersectionObserver" in window)
        || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
    }

    // Les cartes sont masquées ici, dans le même calcul que leur création :
    // elles n'ont donc jamais été affichées, et rien ne clignote.
    track.classList.add("is-armed");

    let observerAlive = false;
    let batchSize = 0;
    let batchStart = 0;

    const observer = new IntersectionObserver((entries) => {
        // L'observateur répond, même pour dire « pas encore visible ».
        observerAlive = true;
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            // Les cartes qui apparaissent dans le même mouvement se décalent
            // entre elles ; au-delà, le compteur repart de zéro.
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

document.addEventListener("DOMContentLoaded", () => {
    const titleElement = document.getElementById("rubrique-title");
    if (!titleElement) return;

    const urlParams = new URLSearchParams(window.location.search);
    const requestedCategory = urlParams.get("cat") || "politique";
    const cat = mediaData[requestedCategory] ? requestedCategory : "politique";
    const data = mediaData[cat];

    document.title = `L’envers — ${data.titre}`;
    document.getElementById("ariane-current").textContent = data.titre;
    titleElement.textContent = data.titre;

    // ── Liste des articles de la rubrique ────────────────────────────────
    // Les articles publiés depuis l'administration sont déjà placés en tête de
    // category.articles, mais sans leur image : on va la rechercher ici pour
    // que les cartes soient illustrées.
    const publishedBySlug = new Map(homeArticles.map((article) => [article.slug, article]));

    const articles = data.articles.map((article, index) => {
        const slug = article.slug || slugifyArticle(article.titre);
        const published = publishedBySlug.get(slug);
        const source = published || article;
        return {
            slug,
            titre: article.titre,
            desc: article.desc || source.desc || "",
            categorie: article.categorie || data.titre,
            type: article.type || "",
            image: photoForArticle(source, data, index),
            href: `article.html?slug=${encodeURIComponent(slug)}`
        };
    });

    const featuredSection = document.getElementById("rub-featured");
    const track = document.getElementById("articles-container");
    const count = document.querySelector(".article-count");

    // ── Rubrique vide ────────────────────────────────────────────────────
    if (articles.length === 0) {
        if (featuredSection) featuredSection.hidden = true;
        const empty = document.createElement("p");
        empty.className = "articles-empty";
        empty.textContent = "Aucun article dans cette rubrique pour le moment.";
        track.replaceChildren(empty);
        if (count) count.textContent = "0 article";
        return;
    }

    // ── Le dernier article, mis en avant ─────────────────────────────────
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
    }

    // ── Toute la rubrique en cartes carrées ──────────────────────────────
    track.replaceChildren(...articles.map((article) => {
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
        more.append("Lire", Object.assign(document.createElement("span"), { textContent: "→" }));
        copy.append(heading, summary, more);

        card.append(media, copy);
        return card;
    }));

    if (count) {
        count.textContent = `${articles.length} article${articles.length > 1 ? "s" : ""}`;
    }

    setupRubriqueCarousel(track);
    revealCards(track);

    document.querySelectorAll(".main-nav a").forEach((link) => {
        const href = link.getAttribute("href");
        link.classList.toggle("active", Boolean(href) && href.includes(`cat=${cat}`));
    });
});