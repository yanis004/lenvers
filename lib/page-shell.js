// Pages servies « déjà remplies » : le gabarit HTML statique reçoit, dans son en-tête, les données
// du site (plus besoin d'attendre /api/site-data après le chargement) et le préchargement de la
// photo principale. Le contenu reste affiché par les scripts habituels, à l'identique.
import { loadSiteData } from "./site-data";

const shells = new Map();
const SHELL_MS = 5 * 60 * 1000;

// Gabarit statique d'origine (« shell=1 » : le middleware le laisse passer sans réécriture).
export async function readShell(origin, file) {
    const cached = shells.get(file);
    if (cached && Date.now() - cached.at < SHELL_MS) return cached.html;
    const response = await fetch(`${origin}/legacy/${file}?shell=1`, { cache: "no-store" });
    if (!response.ok) throw new Error(`Gabarit ${file} indisponible (${response.status}).`);
    const html = await response.text();
    // Garde-fou : on ne garde que la vraie page du site (jamais une redirection, ex. vers la connexion).
    if (!html.includes('<script src="data.js"></script>') || response.redirected) {
        throw new Error(`Gabarit ${file} inattendu (redirection ou contenu différent).`);
    }
    shells.set(file, { html, at: Date.now() });
    return html;
}

// Même adresse que articleImageUrl() côté navigateur (data.js) : la photo préchargée sert telle quelle.
export function lightImagePath(article, width) {
    if (!article?.image) return "";
    if (article.image.startsWith("https://images.unsplash.com/")) {
        try {
            const url = new URL(article.image);
            url.searchParams.set("w", String(width));
            url.searchParams.set("auto", "format");
            return url.href;
        } catch {
            return "";
        }
    }
    const version = Date.parse(article.updatedAt || article.dateISO || "") || 0;
    return `/api/img/${encodeURIComponent(article.slug)}/${width}/${version.toString(36)}`;
}

const escapeAttribute = (value) => String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;");

// Temps de lecture calculé ici : la page n'a plus besoin du texte complet pour l'afficher.
const readingMinutes = (article) => {
    const words = (article.sections || []).flatMap((section) => section.paragraphes || [])
        .join(" ").split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.ceil(words / 220));
};

// Données « légères » : sans le texte des articles (la moitié du poids), sauf celui de l'article affiché.
// Le texte complet reste disponible via /api/site-data (recherche dans le texte, par exemple).
export function lightenSiteData(data, keepBodyFor = "") {
    return {
        ...data,
        light: true,
        articles: data.articles.map((article) => (article.slug === keepBodyFor
            ? { ...article, readingMinutes: readingMinutes(article) }
            : { ...article, sections: [], readingMinutes: readingMinutes(article) }))
    };
}

// Ajoute les données et le préchargement d'image juste avant </head>.
export async function injectSiteData(html, { preloadImage = "", keepBodyFor = "" } = {}) {
    let data;
    try {
        data = lightenSiteData(await loadSiteData(), keepBodyFor);
    } catch (error) {
        // Sans données injectées, la page les charge elle-même comme avant : rien n'est cassé.
        console.error("Page pré-remplie : données indisponibles.", error?.message || error);
        return { html, data: null };
    }
    const json = JSON.stringify(data).replace(/</g, "\\u003c");
    const tags = [
        preloadImage ? `<link rel="preload" as="image" href="${escapeAttribute(preloadImage)}" fetchpriority="high">` : "",
        `<script type="application/json" id="lenvers-site-data">${json}</script>`
    ].filter(Boolean).join("\n    ");
    return { html: html.replace("</head>", `    ${tags}\n</head>`), data };
}

// En-têtes : la page est servie tout de suite depuis le réseau Netlify (cache partagé entre ses serveurs,
// « durable ») et rafraîchie en arrière-plan au-delà de 60 s. Une nouvelle publication apparaît donc
// en une minute environ, sans qu'aucun lecteur n'attende la fabrication de la page.
// L'adresse complète (avec ?cat=… ou ?slug=…) distingue les pages en cache.
export const PAGE_HEADERS = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "public, max-age=0, must-revalidate",
    // Étiqueté « site-data » : vidé instantanément à chaque publication (voir lib/purge-cache).
    // Filet de sécurité court si la purge n'est pas disponible (local, ou outil non installé).
    "Netlify-Cache-Tag": "site-data",
    "Netlify-CDN-Cache-Control": "public, durable, max-age=15, stale-while-revalidate=60",
    "Netlify-Vary": "query"
};
