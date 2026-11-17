// Lecture des flux RSS / Atom et extraction du texte des pages d'actualité.
// Sans dépendance : les flux d'actualité suivent des formats simples et stables.
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

const USER_AGENT = "LenversBot/1.0 (+generation d'articles; contact via le site)";
const MAX_BYTES = 3 * 1024 * 1024;

// Plages d'adresses internes / réservées que le serveur ne doit jamais appeler.
const BLOCKED = new BlockList();
[
    ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
    ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]
].forEach(([address, prefix]) => BLOCKED.addSubnet(address, prefix, "ipv4"));
[
    ["::", 128], ["::1", 128], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8], ["64:ff9b::", 96]
].forEach(([address, prefix]) => BLOCKED.addSubnet(address, prefix, "ipv6"));

function isBlockedAddress(address) {
    const family = isIP(address);
    if (!family) return true;
    if (family === 6) {
        // Adresse IPv4 déguisée en IPv6 (::ffff:7f00:1 = 127.0.0.1).
        const mapped = address.toLowerCase().match(/^::ffff:(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/);
        if (mapped) {
            const v4 = mapped[1] || [parseInt(mapped[2], 16) >> 8, parseInt(mapped[2], 16) & 255,
                parseInt(mapped[3], 16) >> 8, parseInt(mapped[3], 16) & 255].join(".");
            return BLOCKED.check(v4, "ipv4");
        }
        return BLOCKED.check(address, "ipv6");
    }
    return BLOCKED.check(address, "ipv4");
}

// Refuse les adresses non HTTPS ou visant manifestement le réseau interne
// (vérification rapide, sans résolution DNS).
export function assertPublicHttpsUrl(value) {
    let url;
    try {
        url = new URL(value);
    } catch {
        throw new Error("Adresse invalide.");
    }
    if (url.protocol !== "https:") throw new Error("Seules les adresses HTTPS sont acceptées.");
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (host === "localhost" || /\.(localhost|local|internal|lan|home|corp)$/.test(host) ||
        (isIP(host) && isBlockedAddress(host))) {
        throw new Error("Adresse interne refusée.");
    }
    return url;
}

// Vérification complète : le nom d'hôte est résolu et aucune adresse obtenue
// ne doit être interne (empêche les domaines qui pointent vers 127.0.0.1, etc.).
async function assertResolvesPublic(url) {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true, verbatim: true });
    if (!addresses.length || addresses.some(({ address }) => isBlockedAddress(address))) {
        throw new Error("Adresse interne refusée.");
    }
}

async function readLimited(response) {
    const reader = response.body?.getReader();
    if (!reader) return "";
    const chunks = [];
    let total = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_BYTES) {
            await reader.cancel();
            throw new Error("Document trop volumineux.");
        }
        chunks.push(value);
    }
    return new TextDecoder("utf-8").decode(Buffer.concat(chunks));
}

async function fetchText(startUrl, { timeoutMs, accept }) {
    const signal = AbortSignal.timeout(timeoutMs);
    let url = assertPublicHttpsUrl(startUrl);
    // Redirections suivies à la main : chaque étape est revérifiée.
    for (let hop = 0; hop <= 5; hop += 1) {
        await assertResolvesPublic(url);
        const response = await fetch(url, {
            headers: { "User-Agent": USER_AGENT, Accept: accept },
            redirect: "manual",
            signal,
            cache: "no-store"
        });
        if (response.status >= 300 && response.status < 400) {
            const location = response.headers.get("location");
            await response.body?.cancel();
            if (!location) throw new Error(`Redirection sans destination depuis ${url.hostname}.`);
            url = assertPublicHttpsUrl(new URL(location, url).href);
            continue;
        }
        if (!response.ok) {
            await response.body?.cancel();
            if ([401, 403, 429, 451].includes(response.status)) {
                throw new Error(`${url.hostname} refuse la lecture automatique de ses contenus (${response.status}). Choisis le flux d’un autre média.`);
            }
            if (response.status === 404) throw new Error(`Adresse introuvable sur ${url.hostname} (404). Vérifie le lien du flux.`);
            throw new Error(`Réponse ${response.status} de ${url.hostname}.`);
        }
        const length = Number(response.headers.get("content-length") || 0);
        if (length > MAX_BYTES) {
            await response.body?.cancel();
            throw new Error("Document trop volumineux.");
        }
        return { text: await readLimited(response), contentType: response.headers.get("content-type") || "" };
    }
    throw new Error("Trop de redirections.");
}

const NAMED_ENTITIES = {
    amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘",
    rdquo: "”", ldquo: "“", laquo: "«", raquo: "»", hellip: "…", ndash: "–", mdash: "—",
    eacute: "é", egrave: "è", ecirc: "ê", agrave: "à", acirc: "â", ccedil: "ç", ocirc: "ô",
    icirc: "î", iuml: "ï", ucirc: "û", ugrave: "ù", euml: "ë", oelig: "œ", Eacute: "É", Agrave: "À",
    Ccedil: "Ç", Ecirc: "Ê", Egrave: "È", euro: "€", deg: "°", shy: ""
};

export function decodeEntities(value) {
    return String(value ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
        if (entity[0] === "#") {
            const code = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
            return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
        }
        return NAMED_ENTITIES[entity] ?? NAMED_ENTITIES[entity.toLowerCase()] ?? match;
    });
}

function unwrapCdata(value) {
    return String(value ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
}

export function htmlToText(value) {
    let html = unwrapCdata(value);
    // Certains flux encodent le HTML de la description (&lt;p&gt;…) : on le décode
    // d'abord pour pouvoir retirer ces balises comme les autres.
    if (/&lt;\/?[a-z]/i.test(html)) html = decodeEntities(html);
    return decodeEntities(
        html
            .replace(/<(script|style|noscript|svg|figure|figcaption)[\s\S]*?<\/\1>/gi, " ")
            .replace(/<br\s*\/?>/gi, "\n")
            .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
            .replace(/<[^>]+>/g, " ")
    ).replace(/[ \t ]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}

function tag(block, names) {
    for (const name of names) {
        const escaped = name.replace(":", "\\:");
        const match = block.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)</${escaped}>`, "i"));
        if (match) return unwrapCdata(match[1]).trim();
    }
    return "";
}

function atomLink(block) {
    const links = [...block.matchAll(/<link\b([^>]*)\/?>/gi)].map((match) => match[1]);
    const pick = links.find((attrs) => /rel=["']alternate["']/i.test(attrs)) ||
        links.find((attrs) => !/rel=/i.test(attrs)) || links[0];
    const href = pick && pick.match(/href=["']([^"']+)["']/i);
    return href ? decodeEntities(href[1]) : "";
}

const FEED_ACCEPT = "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5";
const looksLikeFeed = (text) => /<(rss|feed|rdf:RDF)[\s>]/i.test(text.slice(0, 5000));

// Adresse du flux déclaré par une page web (<link rel="alternate" type="application/rss+xml">).
function discoverFeedUrl(html, pageUrl) {
    for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
        const tagText = match[0];
        if (!/rel=["'][^"']*alternate/i.test(tagText)) continue;
        if (!/type=["']application\/(rss|atom)\+xml["']/i.test(tagText)) continue;
        const href = tagText.match(/href=["']([^"']+)["']/i);
        if (href) {
            try {
                return new URL(decodeEntities(href[1]), pageUrl).href;
            } catch {
                // lien mal formé : on essaie le suivant
            }
        }
    }
    return null;
}

// Image HTTPS absolue, ou null.
function httpsImage(value, base) {
    if (!value) return null;
    try {
        const url = new URL(decodeEntities(value).trim(), base);
        return url.protocol === "https:" ? url.href : null;
    } catch {
        return null;
    }
}

// Image d'un élément de flux : media:content (la plus large), media:thumbnail,
// enclosure de type image, ou première image de la description.
function feedItemImage(block) {
    const attr = (tagText, name) => tagText.match(new RegExp(`${name}=["']([^"']+)["']`, "i"))?.[1];
    const media = [...block.matchAll(/<media:content\b[^>]*>/gi)].map((m) => m[0])
        .filter((tagText) => !/medium=["'](video|audio)["']/i.test(tagText) && !/type=["'](video|audio)\//i.test(tagText))
        .sort((a, b) => (Number(attr(b, "width")) || 0) - (Number(attr(a, "width")) || 0));
    const candidates = [
        ...media.map((tagText) => attr(tagText, "url")),
        ...[...block.matchAll(/<media:thumbnail\b[^>]*>/gi)].map((m) => attr(m[0], "url")),
        ...[...block.matchAll(/<enclosure\b[^>]*>/gi)].map((m) => m[0])
            .filter((tagText) => /type=["']image\//i.test(tagText) || /\.(jpe?g|png|webp|avif)(\?|["'])/i.test(tagText))
            .map((tagText) => attr(tagText, "url")),
        decodeEntities(unwrapCdata(block)).match(/<img\b[^>]*src=["']([^"']+)["']/i)?.[1]
    ];
    for (const candidate of candidates) {
        const url = httpsImage(candidate);
        if (url) return url;
    }
    return null;
}

// Renvoie les éléments du flux, du plus récent au plus ancien.
// Accepte aussi l'adresse d'une page web qui déclare son flux.
export async function readFeed(feedUrl, { timeoutMs = 8000, maxItems = 20 } = {}) {
    let { text } = await fetchText(feedUrl, { timeoutMs, accept: FEED_ACCEPT });
    if (!looksLikeFeed(text)) {
        const discovered = discoverFeedUrl(text, feedUrl);
        if (!discovered) {
            throw new Error("Ce lien mène à une page web, pas à un flux RSS ou Atom, et aucun flux n’y est déclaré. Cherche l’adresse du flux (souvent …/rss ou …/feed) sur le site du média.");
        }
        ({ text } = await fetchText(discovered, { timeoutMs, accept: FEED_ACCEPT }));
        if (!looksLikeFeed(text)) throw new Error("Le flux déclaré par cette page est illisible.");
    }
    const isAtom = /<feed[\s>]/i.test(text) && !/<rss[\s>]/i.test(text);
    const blocks = [...text.matchAll(isAtom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi)]
        .map((match) => match[0]);

    const items = blocks.map((block) => {
        const link = isAtom ? atomLink(block) : decodeEntities(tag(block, ["link"])) || atomLink(block);
        const image = feedItemImage(block);
        const guid = decodeEntities(tag(block, isAtom ? ["id"] : ["guid"]));
        const dateText = tag(block, isAtom ? ["published", "updated"] : ["pubDate", "dc:date", "published", "updated"]);
        const date = dateText ? new Date(decodeEntities(dateText)) : null;
        return {
            title: htmlToText(tag(block, ["title"])).replace(/\n+/g, " "),
            link: link.trim(),
            guid: guid.trim(),
            summary: htmlToText(tag(block, ["content:encoded", "description", "summary", "content"])),
            image,
            publishedAt: date && !Number.isNaN(date.getTime()) ? date : null
        };
    }).filter((item) => item.title && item.link);

    items.sort((a, b) => (b.publishedAt?.getTime() || 0) - (a.publishedAt?.getTime() || 0));
    return items.slice(0, maxItems);
}

// Phrases d'interface des sites de presse, sans rapport avec l'actualité.
const BOILERPLATE = /(connectez-vous|créez un compte|abonnez-vous|réservé aux abonnés|cookies?|newsletter|lire aussi|tous droits réservés|javascript|publicité|partager (cet|l’|l')article)/i;

// Texte principal d'une page d'actualité (paragraphes de l'article), au mieux.
export async function readArticleText(pageUrl, options = {}) {
    return (await readArticlePage(pageUrl, options)).text;
}

// Texte de l'article et image principale déclarée par la page (og:image / twitter:image).
export async function readArticlePage(pageUrl, { timeoutMs = 8000, maxChars = 9000 } = {}) {
    const { text, contentType } = await fetchText(pageUrl, {
        timeoutMs,
        accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5"
    });
    if (contentType && !/html/i.test(contentType)) return { text: "", image: null, imageCaption: "" };
    let image = null;
    let imageCaption = "";
    for (const meta of text.matchAll(/<meta\b[^>]*>/gi)) {
        const tagText = meta[0];
        const content = tagText.match(/content=["']([^"']+)["']/i)?.[1];
        // Description de l'image fournie par le média : elle sert de légende.
        if (!imageCaption && content && /(property|name)=["'](og:image:alt|twitter:image:alt)["']/i.test(tagText)) {
            imageCaption = decodeEntities(content).replace(/\s+/g, " ").trim();
            continue;
        }
        if (!image && /(property|name)=["'](og:image(:secure_url)?|twitter:image)["']/i.test(tagText)) {
            image = httpsImage(content, pageUrl);
        }
    }
    // À défaut, la légende placée sous la première photo de l'article.
    if (!imageCaption) {
        const figcaption = text.match(/<figcaption[\s>][\s\S]*?<\/figcaption>/i)?.[0];
        if (figcaption) imageCaption = htmlToText(figcaption).replace(/\s+/g, " ").trim();
    }
    if (imageCaption.length < 8 || imageCaption.length > 220) imageCaption = "";
    return { text: extractArticleText(text, maxChars), image, imageCaption };
}

function extractArticleText(text, maxChars) {
    const cleaned = text.replace(/<(script|style|noscript|svg|nav|header|footer|aside|form)[\s\S]*?<\/\1>/gi, " ");
    const scope = cleaned.match(/<article[\s>][\s\S]*?<\/article>/i)?.[0] ||
        cleaned.match(/<main[\s>][\s\S]*?<\/main>/i)?.[0] || cleaned;
    const paragraphs = [...scope.matchAll(/<p[\s>][\s\S]*?<\/p>/gi)]
        .map((match) => htmlToText(match[0]).replace(/\n+/g, " "))
        .filter((paragraph) => paragraph.length >= 60 && !BOILERPLATE.test(paragraph));
    let result = "";
    for (const paragraph of paragraphs) {
        if (result.length + paragraph.length > maxChars) break;
        result += `${paragraph}\n\n`;
    }
    return result.trim();
}

// Durée iTunes (« 1:05:12 », « 18:30 » ou secondes) → libellé lisible (« 1 h 05 », « 18 min »).
function durationLabel(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    const parts = text.split(":").map((part) => Number.parseInt(part, 10));
    if (parts.some((part) => !Number.isFinite(part))) return "";
    const seconds = parts.reduce((total, part) => total * 60 + part, 0);
    if (seconds <= 0) return "";
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.round((seconds % 3600) / 60);
    return hours ? `${hours} h ${String(minutes).padStart(2, "0")}` : `${Math.max(1, minutes)} min`;
}

// Lien audio absolu en HTTPS. Les liens « http:// » sont passés en « https:// »
// (les hébergeurs de podcasts servent quasiment tous les deux).
function secureAudioUrl(value, base) {
    if (!value) return null;
    try {
        const url = new URL(decodeEntities(value).trim(), base);
        if (url.protocol === "http:") url.protocol = "https:";
        return url.protocol === "https:" ? url.href : null;
    } catch {
        return null;
    }
}

// Épisodes d'un flux RSS de podcast (Ausha, Acast, Spotify for Podcasters…),
// du plus récent au plus ancien. Seuls les épisodes avec un fichier audio HTTPS sont gardés.
export async function readPodcastFeed(feedUrl, { timeoutMs = 10000, maxItems = 30 } = {}) {
    const { text } = await fetchText(feedUrl, { timeoutMs, accept: FEED_ACCEPT });
    if (!/<rss[\s>]/i.test(text.slice(0, 5000))) {
        throw new Error("Ce lien n’est pas un flux RSS de podcast. Copie l’adresse du flux RSS fournie par ta plateforme d’hébergement (Ausha, Acast…).");
    }
    const attr = (tagText, name) => tagText?.match(new RegExp(`${name}=["']([^"']+)["']`, "i"))?.[1];
    const channelImage = httpsImage(attr(text.match(/<itunes:image\b[^>]*>/i)?.[0], "href"), feedUrl)
        || httpsImage(text.match(/<image>[\s\S]*?<url>([\s\S]*?)<\/url>/i)?.[1], feedUrl);

    const episodes = [...text.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map((match) => {
        const block = match[0];
        // Fichier audio : <enclosure> ou <media:content> de type audio (ou extension audio).
        const isAudio = (tagText) => /type=["']audio\//i.test(tagText) || /medium=["']audio["']/i.test(tagText)
            || /\.(mp3|m4a|aac|ogg|oga|opus|wav)(\?|#|["'])/i.test(tagText);
        const audioTag = [...block.matchAll(/<(?:enclosure|media:content)\b[^>]*>/gi)].map((m) => m[0]).find(isAudio);
        const audioUrl = secureAudioUrl(attr(audioTag, "url"), feedUrl);
        const dateText = tag(block, ["pubDate", "dc:date"]);
        const date = dateText ? new Date(decodeEntities(dateText)) : null;
        return {
            guid: decodeEntities(tag(block, ["guid"])).trim() || audioUrl,
            title: htmlToText(tag(block, ["title"])).replace(/\n+/g, " ").slice(0, 160),
            description: htmlToText(tag(block, ["itunes:summary", "description", "content:encoded"])).replace(/\s+/g, " ").slice(0, 600),
            audioUrl,
            durationLabel: durationLabel(decodeEntities(tag(block, ["itunes:duration"]))),
            imageUrl: httpsImage(attr(block.match(/<itunes:image\b[^>]*>/i)?.[0], "href"), feedUrl) || channelImage,
            publishedAt: date && !Number.isNaN(date.getTime()) ? date : null
        };
    }).filter((episode) => episode.title && episode.audioUrl);

    if (!episodes.length) {
        const itemCount = (text.match(/<item[\s>]/gi) || []).length;
        throw new Error(itemCount
            ? `Ce flux contient ${itemCount} élément(s) mais aucun fichier audio : ce n’est pas un flux de podcast (flux d’articles ?), ou le podcast est réservé à une plateforme (ex. exclusivité Spotify). Utilise le flux RSS fourni par ton hébergeur de podcast.`
            : "Ce flux ne contient aucun épisode pour le moment.");
    }
    episodes.sort((a, b) => (b.publishedAt?.getTime() || 0) - (a.publishedAt?.getTime() || 0));
    return episodes.slice(0, maxItems);
}
