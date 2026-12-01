// Recherche de photos libres pour illustrer les articles (jamais la photo d'un autre média).
// Sources : Wikimedia Commons et Openverse (sans clé), Pexels si PEXELS_API_KEY est configurée
// (clé gratuite sur https://www.pexels.com/api/).
// Licences acceptées : domaine public, CC0, CC BY, CC BY-SA (usage commercial et modification permis).
// Le crédit enregistré a toujours la forme « Auteur · Licence · Source » : la page article en tire
// les liens vers la photo d'origine et vers la licence, comme l'exigent les licences CC BY.

const USER_AGENT = process.env.IMAGE_FETCH_USER_AGENT || "Mozilla/5.0 (compatible; MediaFreePhotoSearch/1.0)";
const MIN_WIDTH = 1000;
// Cartes, logos, schémas, drapeaux… : pas des photos d'illustration.
const NOT_A_PHOTO = /\b(map|carte|plan|logo|diagram|diagramme|sch[ée]ma|flag|drapeau|blason|coat of arms|signature|graph|chart|icon|ic[ôo]ne|screenshot|capture)\b/i;

const clean = (value, max) => String(value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

// Auteur lisible : premier segment, sans les mentions « (talk) », liens ou dates.
function authorName(raw) {
    // Commons : « No machine-readable author provided. X assumed (based on copyright claims). »
    const assumed = clean(raw, 300).match(/no machine-readable author provided\.\s*(.+?)\s+assumed/i);
    if (assumed) return authorName(assumed[1]);
    if (/no machine-readable author/i.test(clean(raw, 300))) return "Auteur inconnu";
    const text = clean(raw, 200)
        .replace(/^(please )?(attribute|credit)( as)?\s*:\s*/i, "")
        .replace(/['"«»“”]/g, "")
        .replace(/\(.*?\)/g, "")
        .split(/ - |\||,|;|\n/)[0].trim();
    if (!text || /^unknown|^inconnu/i.test(text)) return "Auteur inconnu";
    return text.length > 40 ? `${text.slice(0, 39).trim()}…` : text;
}

export function buildCredit({ author, license, source }) {
    return [authorName(author), license, source].filter(Boolean).join(" · ").slice(0, 120);
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getJson(url, { headers = {}, timeoutMs = 7000, retry = true } = {}) {
    const response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...headers }, signal: AbortSignal.timeout(timeoutMs) });
    // Trop de requêtes : une seule nouvelle tentative, après la pause demandée (1,5 s par défaut).
    if (response.status === 429 && retry) {
        await wait(Math.min(4000, Number(response.headers.get("retry-after")) * 1000 || 1500));
        return getJson(url, { headers, timeoutMs, retry: false });
    }
    if (!response.ok) throw new Error(`${new URL(url).host} : statut ${response.status}`);
    return response.json();
}

// Wikimedia limite les requêtes simultanées : les recherches Commons passent une par une.
let commonsQueue = Promise.resolve();
const inCommonsQueue = (task) => {
    const run = commonsQueue.then(task, task);
    commonsQueue = run.catch(() => {});
    return run;
};

const landscape = (width, height) => width && height && width / height >= 1.2 && width / height <= 2.6;

// ── Wikimedia Commons ──
const COMMONS_LICENSE = /^(cc0|cc[ -]by(-sa)?[ -]\d(\.\d)?|public domain|domaine public|pd\b|pdm)/i;

async function searchCommons(query, count = 12) {
    const params = new URLSearchParams({
        action: "query", format: "json", origin: "*",
        generator: "search", gsrnamespace: "6", gsrlimit: String(count),
        gsrsearch: `${query} filetype:bitmap`,
        prop: "imageinfo", iiprop: "url|extmetadata|size|mime", iiurlwidth: "1600"
    });
    const data = await inCommonsQueue(() => getJson(`https://commons.wikimedia.org/w/api.php?${params}`));
    const pages = Object.values(data.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
    return pages.map((page) => {
        const info = page.imageinfo?.[0];
        const meta = info?.extmetadata || {};
        const license = clean(meta.LicenseShortName?.value, 40);
        if (!info || info.mime !== "image/jpeg" || !COMMONS_LICENSE.test(license)) return null;
        if (!landscape(info.width, info.height) || info.width < MIN_WIDTH) return null;
        if (NOT_A_PHOTO.test(page.title)) return null;
        // Restrictions (droit à l'image, marque…) : on écarte par prudence.
        if (clean(meta.Restrictions?.value, 200)) return null;
        const description = clean(meta.ImageDescription?.value, 160);
        // Wikimedia ne sert que des largeurs standard (330, 960, 1280, 1920…) : on garde l'adresse
        // donnée par l'API, sans ses paramètres de suivi.
        const full = (info.thumburl || info.url).split("?")[0];
        return {
            url: full,
            thumb: full.replace(/\/\d+px-/, "/330px-"),
            page: info.descriptionurl,
            credit: buildCredit({ author: meta.Artist?.value, license: /^pd|public|domaine/i.test(license) ? "Domaine public" : license, source: "Wikimedia Commons" }),
            description,
            label: `${clean(page.title.replace(/^File:/, "").replace(/\.[a-z]+$/i, "").replace(/_/g, " "), 120)}${description ? ` — ${description}` : ""}`,
            source: "Wikimedia Commons"
        };
    }).filter(Boolean);
}

// ── Openverse (photos Flickr, Wikimedia… sous licence libre) ──
const OPENVERSE_LICENSES = { cc0: "CC0", pdm: "Domaine public", by: "CC BY", "by-sa": "CC BY-SA" };
const OPENVERSE_SOURCES = { flickr: "Flickr", wikimedia: "Wikimedia Commons" };

async function searchOpenverse(query, count = 12) {
    const params = new URLSearchParams({
        q: query, license: "cc0,pdm,by,by-sa", aspect_ratio: "wide", size: "large",
        // Sources dont l'origine et l'auteur sont fiables (et reconnues comme libres par le site).
        source: "flickr,wikimedia",
        mature: "false", page_size: String(count)
    });
    const data = await getJson(`https://api.openverse.org/v1/images/?${params}`);
    return (data.results || []).map((result) => {
        const license = OPENVERSE_LICENSES[result.license];
        if (!license || !/^https:/.test(result.url || "")) return null;
        if (!/\.jpe?g($|\?)/i.test(result.url) && result.filetype !== "jpg") return null;
        if ((result.width && result.width < MIN_WIDTH) || NOT_A_PHOTO.test(result.title || "")) return null;
        const version = result.license_version && license.startsWith("CC BY") ? ` ${result.license_version}` : "";
        // Original Wikimedia (parfois 20 Mo) : version standard de 1920 px à la place.
        const commons = result.url.match(/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/(\w\/\w\w)\/([^/]+)$/);
        const url = commons && (result.width || 0) > 1920
            ? `https://upload.wikimedia.org/wikipedia/commons/thumb/${commons[1]}/${commons[2]}/1920px-${commons[2]}`
            : result.url;
        return {
            url,
            thumb: result.thumbnail || result.url,
            page: result.foreign_landing_url,
            credit: buildCredit({ author: result.creator, license: `${license}${version}`, source: OPENVERSE_SOURCES[result.source] || "Openverse" }),
            description: clean(result.title, 160),
            label: [clean(result.title, 120), (result.tags || []).slice(0, 8).map((tag) => tag.name).join(", ")].filter(Boolean).join(" — "),
            source: OPENVERSE_SOURCES[result.source] || "Openverse"
        };
    }).filter(Boolean);
}

// ── Pexels (https://www.pexels.com/api/documentation/) ──
// Clé brute dans l'en-tête Authorization. Limite : 200 requêtes/heure, 20 000/mois. Après un refus
// « trop de requêtes » (429), Pexels est mis de côté 15 minutes : les autres banques prennent le relais.
// Obligations : lien visible vers Pexels et crédit du photographe avec lien vers la photo (page article).
let pexelsPausedUntil = 0;
async function searchPexels(query, count = 12, { locale = "fr-FR" } = {}) {
    const key = process.env.PEXELS_API_KEY;
    if (!key || Date.now() < pexelsPausedUntil) return [];
    const params = new URLSearchParams({ query, orientation: "landscape", per_page: String(Math.min(count, 80)), locale });
    let data;
    try {
        data = await getJson(`https://api.pexels.com/v1/search?${params}`, { headers: { Authorization: key }, retry: false });
    } catch (error) {
        if (/statut 429/.test(error?.message || "")) pexelsPausedUntil = Date.now() + 15 * 60 * 1000;
        throw error;
    }
    return (data.photos || []).filter((photo) => photo.width >= MIN_WIDTH && photo.src?.large2x).map((photo) => ({
        // Variante documentée « large2x » (environ 1 880 px de large, compressée par Pexels).
        url: photo.src.large2x,
        thumb: photo.src.medium,
        page: photo.url,
        credit: buildCredit({ author: photo.photographer, license: "", source: "Pexels" }),
        description: clean(photo.alt, 160),
        label: clean(photo.alt, 200) || "Photo Pexels",
        source: "Pexels"
    }));
}

const SEARCHERS = { commons: searchCommons, openverse: searchOpenverse, pexels: searchPexels };

// Recherche manuelle (administration) : toutes les sources, résultats mêlés.
export async function searchFreePhotos(query, { perSource = 8 } = {}) {
    const q = clean(query, 120);
    if (!q) return { results: [], errors: [] };
    // Recherche tapée par la rédaction, en français : Pexels cherche en français.
    const settled = await Promise.allSettled(Object.entries(SEARCHERS).map(async ([name, search]) => [name, await search(q, perSource * 2, { locale: "fr-FR" })]));
    const errors = [];
    const lists = [];
    settled.forEach((outcome) => {
        if (outcome.status === "fulfilled") lists.push(outcome.value[1].slice(0, perSource));
        else errors.push(String(outcome.reason?.message || outcome.reason));
    });
    // Entrelacées : une de chaque source à tour de rôle.
    const results = [];
    for (let index = 0; lists.some((list) => index < list.length); index += 1) {
        lists.forEach((list) => { if (list[index]) results.push(list[index]); });
    }
    return { results, errors, pexels: Boolean(process.env.PEXELS_API_KEY) };
}

/**
 * Choix automatique d'une photo pour un article.
 * @param {{ specific?: string, scene?: string, broad?: string }} queries
 *   specific : personnalité ou lieu précis (cherché sur Commons) ; scene : sujet générique en anglais ;
 *   broad : thème large en anglais.
 * @param {Set<string>} [exclude] photos déjà utilisées par d'autres articles
 * @param {(candidates: object[]) => Promise<number>} [judge] choisit l'indice de la meilleure candidate
 *   (-1 : aucune ne convient). Sans juge : la première.
 */
export async function pickFreePhoto(queries, exclude = new Set(), judge) {
    // Une seule requête Pexels par article (limite de 200 par heure, même en remplaçant tout le site).
    const plan = [
        ["commons", queries.specific, 6],
        ["pexels", queries.scene, 6],
        ["openverse", queries.scene, 5],
        ["commons", queries.scene, 4],
        ["openverse", queries.broad, 3]
    ].filter(([, query]) => clean(query, 120));
    // Mots-clés automatiques en anglais : Pexels cherche en anglais.
    const settled = await Promise.allSettled(plan.map(async ([name, query, keep]) =>
        (await SEARCHERS[name](clean(query, 120), 12, { locale: "en-US" })).slice(0, keep).map((photo) => ({ ...photo, query }))));
    const seen = new Set();
    const candidates = [];
    settled.forEach((outcome, index) => {
        if (outcome.status === "rejected") {
            console.error(`Photo libre : ${plan[index][0]} indisponible.`, outcome.reason?.message || outcome.reason);
            return;
        }
        outcome.value.forEach((photo) => {
            if (exclude.has(photo.url) || seen.has(photo.url)) return;
            seen.add(photo.url);
            candidates.push(photo);
        });
    });
    // Une photo générique qui montre des gens pourrait être prise pour les personnes de l'article :
    // seules les photos de la recherche nominative (la personnalité elle-même) peuvent en montrer.
    const PEOPLE = /\b(player|joueur|footballer|athlete|man|men|woman|women|homme|femme|people|person|portrait|protest\w*|manifest\w*|crowd|foule|patient|child\w*|enfant|girl|boy|fille|gar[cç]on|selfie|face|visage|soldier|soldat|police\w*|injur\w*|bless\w*)\b/i;
    // Et une photo de la recherche nominative doit citer ce nom (racines de 6 lettres :
    // « Nétanyahou » et « Netanyahu » se reconnaissent), sinon Commons renvoie parfois n'importe qui.
    const roots = (text) => new Set(String(text || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
        .split(/[^a-z0-9]+/).filter((word) => word.length >= 4).map((word) => word.slice(0, 6)));
    const nameRoots = [...roots(queries.specific)];
    const namesIt = (photo) => {
        const label = roots(photo.label);
        return nameRoots.some((root) => label.has(root));
    };
    const safe = candidates.filter((photo) => (photo.query === queries.specific
        ? namesIt(photo)
        : !PEOPLE.test(photo.label || "")));
    candidates.length = 0;
    candidates.push(...safe);
    if (!candidates.length) return null;
    if (!judge) return candidates[0];
    const chosen = await judge(candidates.slice(0, 18));
    return chosen >= 0 ? candidates[chosen] : null;
}

// Hôtes dont les photos sont libres ou appartiennent au site : ne pas les remplacer.
const FREE_HOSTS = /(^|\.)(supabase\.co|wikimedia\.org|pexels\.com|staticflickr\.com|unsplash\.com|openverse\.org)$/i;
export function isFreeImageUrl(url) {
    try {
        const host = new URL(url).hostname;
        if (/(^|\.)supabase\.co$/i.test(host) && !/\/storage\/v1\/object\/public\//.test(url)) return false;
        return FREE_HOSTS.test(host) || url.startsWith("/");
    } catch {
        return false;
    }
}
